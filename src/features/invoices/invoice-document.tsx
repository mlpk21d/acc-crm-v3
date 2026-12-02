import { formatInvoiceDate, formatMoney, invoiceAmounts, invoiceLogo, invoiceMoney, invoiceStatusLabels, type Invoice, type InvoiceParty } from "./model";
import { InvoiceLogo } from "./party-fields";

function PartyAddress({ party, label }: { party: InvoiceParty; label: string }) {
  const location = [party.city, party.state, party.postal].filter(Boolean).join(" ");
  return (
    <section className="invoice-address">
      <h2>{label}</h2>
      <strong>{party.name || "—"}</strong>
      {[party.contact, party.address1, party.address2, location, party.phone, party.email, party.website]
        .map((value, index) => value && <div key={index}>{value}</div>)}
    </section>
  );
}

export function InvoiceDocument({ invoice }: { invoice: Invoice }) {
  const { total, due, alreadyPaid } = invoiceAmounts(invoice);
  const hasPaymentDates = invoice.payments.some(({ date }) => date);
  return (
    <article className="invoice-sheet" aria-label={`Invoice ${invoice.number}`}>
      <header className="invoice-sheet-header">
        <div><InvoiceLogo src={invoiceLogo(invoice)} /><h1>Invoice <span>#{invoice.number}</span></h1></div>
        <div className="invoice-sheet-status">Status <span className={`invoice-badge ${invoice.status}`}>{invoiceStatusLabels[invoice.status]}</span></div>
      </header>
      <div className="invoice-sheet-parties">
        <PartyAddress party={invoice.company} label="From" />
        <PartyAddress party={invoice.billTo} label="Bill To" />
      </div>
      <div className="invoice-sheet-meta">
        <div><h2>Date</h2><time dateTime={invoice.invoiceDate}>{formatInvoiceDate(invoice.invoiceDate)}</time></div>
        <div><h2>Project</h2><strong>{invoice.projectName}</strong></div>
      </div>
      <table className="invoice-sheet-table">
        <thead><tr><th scope="col">#</th><th scope="col">Description</th><th scope="col" className="invoice-number-cell">Amount</th></tr></thead>
        <tbody>{invoice.items.map((item, index) => <tr key={index}>
          <td>{index + 1}</td><td>{item.description}</td><td className="invoice-number-cell">{item.amount ? invoiceMoney(item.amount) : "—"}</td>
        </tr>)}</tbody>
      </table>
      {invoice.payments.length > 0 && <section className="invoice-sheet-payments">
        <h2>Payments</h2>
        <table className="invoice-sheet-table">
          <thead><tr><th scope="col">#</th>{hasPaymentDates && <th scope="col">Date</th>}<th scope="col">Note</th><th scope="col" className="invoice-number-cell">Amount</th></tr></thead>
          <tbody>{invoice.payments.map((payment, index) => <tr key={index}>
            <td>{index + 1}</td>{hasPaymentDates && <td>{payment.date ? formatInvoiceDate(payment.date) : "—"}</td>}
            <td>{payment.note || "—"}</td><td className="invoice-number-cell">{invoiceMoney(payment.amount)}</td>
          </tr>)}</tbody>
        </table>
      </section>}
      <div className="invoice-sheet-footer">
        <section><h2>Notes</h2><div className="invoice-sheet-notes">{invoice.notes}</div></section>
        <dl className="invoice-sheet-totals">
          <div><dt>Invoice Total</dt><dd>{formatMoney(total)}</dd></div>
          {invoice.originalAmountDue && <div><dt>Original Amount Due</dt><dd>{invoiceMoney(invoice.originalAmountDue)}</dd></div>}
          {alreadyPaid > 0 && <div><dt>Amount Already Paid</dt><dd>{formatMoney(alreadyPaid)}</dd></div>}
          <div className="invoice-sheet-due"><dt>{invoice.requestType === "percentage" ? `Payment Requested (${Number(invoice.percentage)}%)` : "Amount Due"}</dt>
            <dd>{formatMoney(due)}</dd></div>
        </dl>
      </div>
    </article>
  );
}
