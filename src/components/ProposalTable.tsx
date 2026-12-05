"use client";

import type { Proposal } from "@/types";

interface ProposalTableProps {
  proposal: Proposal;
}

export default function ProposalTable({ proposal }: ProposalTableProps) {
  const { lineItems, adjustments, fees, taxes, subtotal, total } = proposal;

  return (
    <div className="my-4 rounded-lg border border-gray-200 overflow-hidden bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            <th className="text-left px-4 py-3 font-semibold text-gray-700">
              Line Item
            </th>
            <th className="text-right px-4 py-3 font-semibold text-gray-700">
              Qty
            </th>
            <th className="text-right px-4 py-3 font-semibold text-gray-700">
              Unit Price
            </th>
            <th className="text-right px-4 py-3 font-semibold text-gray-700">
              Duration
            </th>
            <th className="text-right px-4 py-3 font-semibold text-gray-700">
              Subtotal
            </th>
          </tr>
        </thead>
        <tbody>
          {/* Line Items */}
          {lineItems.map((item, i) => (
            <tr key={i} className="border-b border-gray-100">
              <td className="px-4 py-2.5 text-gray-900">{item.description}</td>
              <td className="text-right px-4 py-2.5 text-gray-700">
                {item.quantity}
              </td>
              <td className="text-right px-4 py-2.5 text-gray-700">
                ${item.unitPrice.toLocaleString()} / {item.unit}
              </td>
              <td className="text-right px-4 py-2.5 text-gray-700">
                {item.duration} {item.durationUnit}
              </td>
              <td className="text-right px-4 py-2.5 font-medium text-gray-900">
                ${item.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
            </tr>
          ))}

          {/* Adjustments */}
          {adjustments.length > 0 && (
            <>
              <tr>
                <td
                  colSpan={5}
                  className="px-4 pt-3 pb-1 text-xs font-semibold text-gray-500 uppercase tracking-wide bg-gray-50"
                >
                  Adjustments
                </td>
              </tr>
              {adjustments.map((adj, i) => (
                <tr key={`adj-${i}`} className="border-b border-gray-100">
                  <td colSpan={4} className="px-4 py-2 text-gray-600">
                    {adj.description}
                  </td>
                  <td
                    className={`text-right px-4 py-2 font-medium ${
                      adj.amount < 0 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {adj.amount < 0 ? "−" : "+"}$
                    {Math.abs(adj.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </>
          )}

          {/* Fees */}
          {fees.filter((f) => f.amount > 0).length > 0 && (
            <>
              <tr>
                <td
                  colSpan={5}
                  className="px-4 pt-3 pb-1 text-xs font-semibold text-gray-500 uppercase tracking-wide bg-gray-50"
                >
                  Fees
                </td>
              </tr>
              {fees
                .filter((f) => f.amount > 0)
                .map((fee, i) => (
                  <tr key={`fee-${i}`} className="border-b border-gray-100">
                    <td colSpan={4} className="px-4 py-2 text-gray-600">
                      {fee.description}
                    </td>
                    <td className="text-right px-4 py-2 font-medium text-gray-900">
                      ${fee.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
            </>
          )}

          {/* Subtotal */}
          <tr className="border-t-2 border-gray-300 bg-gray-50">
            <td colSpan={4} className="px-4 py-2.5 font-semibold text-gray-700">
              Subtotal
            </td>
            <td className="text-right px-4 py-2.5 font-semibold text-gray-900">
              ${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </td>
          </tr>

          {/* Tax */}
          {taxes.map((tax, i) => (
            <tr key={`tax-${i}`} className="border-b border-gray-100">
              <td colSpan={4} className="px-4 py-2 text-gray-600">
                {tax.description}
              </td>
              <td className="text-right px-4 py-2 font-medium text-gray-900">
                ${tax.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
            </tr>
          ))}

          {/* Total */}
          <tr className="border-t-2 border-gray-900 bg-blue-50">
            <td
              colSpan={4}
              className="px-4 py-3 font-bold text-lg text-gray-900"
            >
              Total
            </td>
            <td className="text-right px-4 py-3 font-bold text-lg text-blue-700">
              ${total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
