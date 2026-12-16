'use client';

import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    normalizeUnit,
    type CustomShoppingItem,
    type ShoppingListItem,
} from '@/lib/shopping/aggregate';
import type { AddCustomItemInput } from '@/hooks/useHaveItState';

interface ExtendedItem extends ShoppingListItem {
    key?: string;
    isChecked: boolean;
    haveIt: boolean;
}

interface ShoppingListTableProps {
    needToBuyItems: ExtendedItem[];
    alreadyHaveItems: ExtendedItem[];
    onToggleHaveIt: (key: string) => void;
    onToggleChecked: (key: string) => void;
    customItems?: CustomShoppingItem[];
    onAddCustomItem?: (input: AddCustomItemInput) => Promise<void> | void;
    onToggleCustomItem?: (id: number) => Promise<void> | void;
    onDeleteCustomItem?: (id: number) => Promise<void> | void;
}

type TableRowItem =
    | { kind: 'recipe'; item: ExtendedItem; itemKey: string }
    | { kind: 'custom'; item: CustomShoppingItem };

const CATEGORY_ORDER = ['produce', 'dairy', 'meat', 'seafood', 'bakery', 'pantry', 'other'];

const CATEGORY_LABELS: Record<string, string> = {
    produce: '🥬 Produce',
    dairy: '🧀 Dairy',
    meat: '🥩 Meat',
    seafood: '🐟 Seafood',
    bakery: '🍞 Bakery',
    pantry: '🥫 Pantry',
    other: '📦 Other',
};

export function ShoppingListTable({
    needToBuyItems,
    alreadyHaveItems,
    onToggleHaveIt,
    onToggleChecked,
    customItems = [],
    onAddCustomItem,
    onToggleCustomItem,
    onDeleteCustomItem,
}: ShoppingListTableProps) {
    const [haveItExpanded, setHaveItExpanded] = useState(false);
    const [customName, setCustomName] = useState('');
    const [customQuantity, setCustomQuantity] = useState('');
    const [customUnit, setCustomUnit] = useState('');
    const [addingCustom, setAddingCustom] = useState(false);

    const handleAddCustomSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!onAddCustomItem || !customName.trim()) return;

        const parsedQty = customQuantity.trim() ? Number(customQuantity) : 1;
        const quantity = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;

        setAddingCustom(true);
        try {
            await onAddCustomItem({
                name: customName.trim(),
                quantity,
                unit: customUnit.trim(),
            });
            setCustomName('');
            setCustomQuantity('');
            setCustomUnit('');
        } finally {
            setAddingCustom(false);
        }
    };

    const getKey = (item: ExtendedItem) =>
        item.key || `${item.name.toLowerCase()}|${normalizeUnit(item.unit || '')}`;

    const groupRowsByCategory = (rows: TableRowItem[]) => {
        const groups: Record<string, TableRowItem[]> = {};
        rows.forEach((row) => {
            const cat = row.item.category || 'other';
            if (!groups[cat]) groups[cat] = [];
            groups[cat].push(row);
        });
        return groups;
    };

    const formatQuantity = (quantity: number) => {
        if (quantity === Math.floor(quantity)) {
            return quantity.toString();
        }
        return quantity.toFixed(2).replace(/\.?0+$/, '');
    };

    const renderTable = (rows: TableRowItem[], haveItAction: 'mark-have' | 'mark-need' | 'none') => {
        const groups = groupRowsByCategory(rows);
        const sortedCategories = CATEGORY_ORDER.filter((cat) => groups[cat]?.length > 0);
        const showActionColumn = haveItAction !== 'none';

        if (rows.length === 0) {
            return (
                <p className="text-gray-500 text-sm py-4">No items in this section.</p>
            );
        }

        return (
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-gray-200 text-left">
                            <th className="py-2 px-3 w-10"></th>
                            <th className="py-2 px-3 font-medium text-gray-700">Item</th>
                            <th className="py-2 px-3 font-medium text-gray-700 text-right w-20">Qty</th>
                            <th className="py-2 px-3 font-medium text-gray-700 w-24">Unit</th>
                            {showActionColumn && (
                                <th className="py-2 px-3 font-medium text-gray-700 text-center w-28">
                                    {haveItAction === 'mark-have' ? 'Have it?' : 'Action'}
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {sortedCategories.map((category) => (
                            <React.Fragment key={category}>
                                {/* Category Header */}
                                <tr className="bg-gray-50">
                                    <td colSpan={showActionColumn ? 5 : 4} className="py-2 px-3 font-medium text-gray-600">
                                        {CATEGORY_LABELS[category] || category}
                                    </td>
                                </tr>
                                {/* Items in Category */}
                                {groups[category].map((row, index) => {
                                    const isChecked = row.item.isChecked;
                                    const rowKey =
                                        row.kind === 'custom'
                                            ? `custom-${row.item.id}`
                                            : `${row.item.name}-${row.item.unit || 'no-unit'}-${index}`;

                                    return (
                                        <tr
                                            key={rowKey}
                                            className={`border-b border-gray-100 hover:bg-gray-50 transition-colors ${isChecked ? 'opacity-50 line-through' : ''}`}
                                        >
                                            <td className="py-2 px-3">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        row.kind === 'custom'
                                                            ? onToggleCustomItem?.(row.item.id)
                                                            : onToggleChecked(row.itemKey)
                                                    }
                                                    data-testid={row.kind === 'custom' ? 'check-custom-item' : 'check-item'}
                                                    aria-label={`Mark ${row.item.name} as ${isChecked ? 'unchecked' : 'checked'}`}
                                                    className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${isChecked
                                                        ? 'bg-green-500 border-green-500 text-white'
                                                        : 'border-gray-300 hover:border-gray-400'
                                                        }`}
                                                >
                                                    {isChecked && <Check className="w-3 h-3" />}
                                                </button>
                                            </td>
                                            <td className="py-2 px-3 text-gray-900">
                                                <span>{row.item.name}</span>
                                                {row.kind === 'custom' && (
                                                    <span className="ml-2 inline-block text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded no-underline">
                                                        Custom
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2 px-3 text-right text-gray-700 font-mono">
                                                {formatQuantity(row.item.quantity)}
                                            </td>
                                            <td className="py-2 px-3 text-gray-500">{row.item.unit || '-'}</td>
                                            {showActionColumn && (
                                                <td className="py-2 px-3 text-center">
                                                    {row.kind === 'custom' ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => onDeleteCustomItem?.(row.item.id)}
                                                            aria-label={`Delete ${row.item.name}`}
                                                            data-testid="delete-custom-item"
                                                            className="inline-flex items-center justify-center p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => onToggleHaveIt(row.itemKey)}
                                                            className={`text-xs px-2 py-1 rounded transition-colors ${
                                                                haveItAction === 'mark-have'
                                                                    ? 'bg-gray-100 hover:bg-green-100 text-gray-600 hover:text-green-700'
                                                                    : 'bg-gray-100 hover:bg-blue-100 text-gray-600 hover:text-blue-700'
                                                            }`}
                                                        >
                                                            {haveItAction === 'mark-have' ? 'Have it?' : 'Need to buy'}
                                                        </button>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </React.Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    const needToBuyRows: TableRowItem[] = [
        ...needToBuyItems.map((item) => ({
            kind: 'recipe' as const,
            item,
            itemKey: getKey(item),
        })),
        ...customItems.map((item) => ({
            kind: 'custom' as const,
            item,
        })),
    ];

    const alreadyHaveRows: TableRowItem[] = alreadyHaveItems.map((item) => ({
        kind: 'recipe' as const,
        item,
        itemKey: getKey(item),
    }));

    return (
        <div className="space-y-6">
            {/* Need to Buy Section */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 bg-blue-50 border-b border-blue-100">
                    <h2 className="font-semibold text-blue-900 flex items-center gap-2">
                        🛒 Need to Buy
                        <span className="text-sm font-normal text-blue-700">
                            ({needToBuyItems.length + customItems.length})
                        </span>
                    </h2>
                </div>
                <div className="p-4">
                    {onAddCustomItem && (
                        <form
                            onSubmit={handleAddCustomSubmit}
                            className="mb-4 flex flex-wrap sm:flex-nowrap items-center gap-2"
                            data-testid="add-custom-item-form"
                        >
                            <input
                                type="text"
                                value={customName}
                                onChange={(e) => setCustomName(e.target.value)}
                                placeholder="Add custom item (e.g. paper towels)"
                                aria-label="Custom item name"
                                className="flex-1 min-w-[160px] rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                            />
                            <input
                                type="number"
                                value={customQuantity}
                                onChange={(e) => setCustomQuantity(e.target.value)}
                                placeholder="Qty"
                                min="0.01"
                                step="any"
                                aria-label="Custom item quantity"
                                className="w-20 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                            />
                            <input
                                type="text"
                                value={customUnit}
                                onChange={(e) => setCustomUnit(e.target.value)}
                                placeholder="Unit"
                                aria-label="Custom item unit"
                                className="w-24 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                            />
                            <Button
                                type="submit"
                                size="sm"
                                disabled={!customName.trim() || addingCustom}
                            >
                                <Plus className="w-4 h-4 mr-1" />
                                Add
                            </Button>
                        </form>
                    )}
                    {renderTable(needToBuyRows, 'mark-have')}
                </div>
            </div>

            {/* Already Have Section */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <button
                    type="button"
                    onClick={() => setHaveItExpanded(!haveItExpanded)}
                    data-testid="toggle-have-it-section"
                    className="w-full px-4 py-3 bg-green-50 border-b border-green-100 flex items-center justify-between"
                >
                    <h2 className="font-semibold text-green-900 flex items-center gap-2">
                        ✓ Already Have
                        <span className="text-sm font-normal text-green-700">({alreadyHaveItems.length})</span>
                    </h2>
                    {haveItExpanded ? (
                        <ChevronUp className="w-5 h-5 text-green-600" />
                    ) : (
                        <ChevronDown className="w-5 h-5 text-green-600" />
                    )}
                </button>
                {haveItExpanded && <div className="p-4">{renderTable(alreadyHaveRows, 'mark-need')}</div>}
            </div>

            {/* Print Section */}
            <div className="hidden print:block">
                <h2 className="font-bold text-lg mb-2">Shopping List</h2>
                {renderTable([...needToBuyRows, ...alreadyHaveRows], 'none')}
            </div>
        </div>
    );
}
