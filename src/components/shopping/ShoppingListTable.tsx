'use client';

import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import type { ShoppingListItem } from '@/lib/shopping/aggregate';

interface ExtendedItem extends ShoppingListItem {
    isChecked: boolean;
    haveIt: boolean;
}

interface ShoppingListTableProps {
    needToBuyItems: ExtendedItem[];
    alreadyHaveItems: ExtendedItem[];
    onToggleHaveIt: (name: string) => void;
    onToggleChecked: (name: string) => void;
}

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
}: ShoppingListTableProps) {
    const [haveItExpanded, setHaveItExpanded] = useState(false);

    // Group items by category
    const groupByCategory = (items: ExtendedItem[]) => {
        const groups: Record<string, ExtendedItem[]> = {};
        items.forEach((item) => {
            const cat = item.category || 'other';
            if (!groups[cat]) groups[cat] = [];
            groups[cat].push(item);
        });
        return groups;
    };

    const formatQuantity = (quantity: number) => {
        if (quantity === Math.floor(quantity)) {
            return quantity.toString();
        }
        return quantity.toFixed(2).replace(/\.?0+$/, '');
    };

    const renderTable = (items: ExtendedItem[], haveItAction: 'mark-have' | 'mark-need' | 'none') => {
        const groups = groupByCategory(items);
        const sortedCategories = CATEGORY_ORDER.filter((cat) => groups[cat]?.length > 0);
        const showActionColumn = haveItAction !== 'none';

        if (items.length === 0) {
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
                                {groups[category].map((item, index) => (
                                    <tr
                                        key={`${item.name}-${item.unit || 'no-unit'}-${index}`}
                                        className={`border-b border-gray-100 hover:bg-gray-50 transition-colors ${item.isChecked ? 'opacity-50 line-through' : ''
                                            }`}
                                    >
                                        <td className="py-2 px-3">
                                            <button
                                                onClick={() => onToggleChecked(`${item.name.toLowerCase()}|${item.unit?.toLowerCase() || ''}`)}
                                                data-testid="check-item"
                                                className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${item.isChecked
                                                    ? 'bg-green-500 border-green-500 text-white'
                                                    : 'border-gray-300 hover:border-gray-400'
                                                    }`}
                                            >
                                                {item.isChecked && <Check className="w-3 h-3" />}
                                            </button>
                                        </td>
                                        <td className="py-2 px-3 text-gray-900">{item.name}</td>
                                        <td className="py-2 px-3 text-right text-gray-700 font-mono">
                                            {formatQuantity(item.quantity)}
                                        </td>
                                        <td className="py-2 px-3 text-gray-500">{item.unit || '-'}</td>
                                        {showActionColumn && (
                                            <td className="py-2 px-3 text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => onToggleHaveIt(`${item.name.toLowerCase()}|${item.unit?.toLowerCase() || ''}`)}
                                                    className={`text-xs px-2 py-1 rounded transition-colors ${
                                                        haveItAction === 'mark-have'
                                                            ? 'bg-gray-100 hover:bg-green-100 text-gray-600 hover:text-green-700'
                                                            : 'bg-gray-100 hover:bg-blue-100 text-gray-600 hover:text-blue-700'
                                                    }`}
                                                >
                                                    {haveItAction === 'mark-have' ? 'Have it?' : 'Need to buy'}
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </React.Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    return (
        <div className="space-y-6">
            {/* Need to Buy Section */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 bg-blue-50 border-b border-blue-100">
                    <h2 className="font-semibold text-blue-900 flex items-center gap-2">
                        🛒 Need to Buy
                        <span className="text-sm font-normal text-blue-700">({needToBuyItems.length})</span>
                    </h2>
                </div>
                <div className="p-4">{renderTable(needToBuyItems, 'mark-have')}</div>
            </div>

            {/* Already Have Section */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <button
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
                {haveItExpanded && <div className="p-4">{renderTable(alreadyHaveItems, 'mark-need')}</div>}
            </div>

            {/* Print Section */}
            <div className="hidden print:block">
                <h2 className="font-bold text-lg mb-2">Shopping List</h2>
                {renderTable([...needToBuyItems, ...alreadyHaveItems], 'none')}
            </div>
        </div>
    );
}
