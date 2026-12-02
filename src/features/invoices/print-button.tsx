"use client";

import { ButtonIcon } from "@/components/button-icon";

export function InvoicePrintButton() {
  return <button type="button" className="invoice-button" onClick={() => window.print()}><ButtonIcon kind="print" />Print</button>;
}
