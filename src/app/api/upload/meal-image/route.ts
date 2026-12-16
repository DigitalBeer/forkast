import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { createRateLimiter, rateLimitResponse } from '@/lib/rate-limit';

const uploadLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 5 * 1024 * 1024;
const BUCKET = 'meal-images';

/**
 * The file's real type from its first bytes. The browser-supplied
 * `file.type` is just a client-provided label, so it isn't trusted on its own.
 */
function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...Array.from(bytes.subarray(start, end)));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = user.id;

    const rate = uploadLimiter.check(userId);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSec);
    }

    const body = await req.json().catch(() => null);
    const path = body?.path as string | undefined;
    if (!path) {
      return NextResponse.json({ error: 'Missing path' }, { status: 400 });
    }

    // Path traversal protection: normalize and verify no `..` remains
    const normalizedPath = path.replace(/\.\./g, '').replace(/\/+/g, '/');
    if (normalizedPath !== path) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }

    if (!path.startsWith(`${userId}/`)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { error } = await supabase.storage.from(BUCKET).remove([path]);
    if (error) {
      logError('Storage remove error', error);
      return NextResponse.json(
        { error: error.message || 'Failed to delete image' },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logError('Error in DELETE /api/upload/meal-image', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = user.id;

    const rate = uploadLimiter.check(userId);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSec);
    }

    const formData = await req.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Unsupported file type. Use JPEG, PNG, or WebP.' },
        { status: 400 },
      );
    }

    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: 'File exceeds 5MB limit.' },
        { status: 400 },
      );
    }

    const ext =
      file.type === 'image/webp'
        ? 'webp'
        : file.type === 'image/png'
          ? 'png'
          : 'jpg';
    const filename = `${userId}/${crypto.randomUUID()}.${ext}`;

    const buffer = new Uint8Array(await file.arrayBuffer());
    if (sniffImageType(buffer) !== file.type) {
      return NextResponse.json(
        { error: 'File contents do not match an allowed image type.' },
        { status: 400 },
      );
    }

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(filename, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      logError('Storage upload error', uploadError);
      return NextResponse.json(
        { error: uploadError.message || 'Failed to upload image' },
        { status: 500 },
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from(BUCKET).getPublicUrl(filename);

    return NextResponse.json({ url: publicUrl }, { status: 200 });
  } catch (error) {
    logError('Error in POST /api/upload/meal-image', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
