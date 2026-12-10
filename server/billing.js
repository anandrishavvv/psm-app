// Business subscription billing: Stripe, Razorpay, eSewa/Khalti & HTML Invoice receipts.
const crypto = require('crypto');
const express = require('express');
const db = require('./db');

const router = express.Router();

const PLAN_PRICES = {
  starter: { INR: 2000, NPR: 3200, USD: 25, days: 30, label: 'Starter Plan (1 Month)' },
  business: { INR: 4500, NPR: 7200, USD: 55, days: 30, label: 'Business Plan (1 Month)' },
  enterprise: { INR: 9000, NPR: 14400, USD: 110, days: 30, label: 'Enterprise Plan (1 Month)' },
};

function activatePlan(invoiceId, providerRef) {
  const inv = db.prepare('select * from invoices where id=?').get(invoiceId);
  if (!inv) throw new Error('Invoice not found');
  if (inv.status !== 'paid') {
    db.prepare('update invoices set status=?, provider_ref=? where id=?').run('paid', String(providerRef || inv.provider_ref || ''), inv.id);
    const org = db.prepare('select * from orgs where id=?').get(inv.org_id);
    if (org) {
      const base = Math.max(Date.now(), Number(org.trial_ends || 0));
      db.prepare('update orgs set plan=?, trial_ends=?, suspended=0 where id=?').run(inv.plan, base + inv.period_days * 864e5, org.id);
    }
    db.logAudit(inv.org_id, 'billing', `Plan upgraded to ${inv.plan} via ${inv.provider} (${inv.currency} ${inv.amount})`);
  }
  return db.prepare('select * from invoices where id=?').get(inv.id);
}

async function createCheckout(org, { plan = 'business', currency = 'INR', provider = 'auto', cycle = 'monthly', baseUrl = '' }) {
  const p = PLAN_PRICES[plan];
  if (!p) throw new Error('Invalid plan');
  const cur = ['INR', 'NPR', 'USD'].includes(currency) ? currency : 'INR';
  const mult = cycle === 'yearly' ? 10 : 1; // 2 months free on yearly
  const days = cycle === 'yearly' ? 365 : p.days;
  const amount = p[cur] * mult;
  const chosen = provider === 'auto'
    ? (process.env.STRIPE_SECRET_KEY ? 'stripe' : process.env.RAZORPAY_KEY_ID ? 'razorpay' : process.env.KHALTI_SECRET_KEY ? 'khalti' : process.env.ESEWA_MERCHANT_CODE ? 'esewa' : 'manual_demo')
    : provider;

  const ref = 'INV-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const res = db.prepare('insert into invoices(org_id,provider,provider_ref,plan,amount,currency,status,period_days,created_at) values(?,?,?,?,?,?,?,?,?)')
    .run(org.id, chosen, ref, plan, amount, cur, 'pending', days, Date.now());
  const invoiceId = res.lastInsertRowid;

  // Stripe Checkout Session (REST API)
  if (chosen === 'stripe' && process.env.STRIPE_SECRET_KEY) {
    const params = new URLSearchParams({
      mode: 'payment',
      'line_items[0][price_data][currency]': cur.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(amount * 100),
      'line_items[0][price_data][product_data][name]': `PSM APP — ${p.label} (${cycle})`,
      'line_items[0][quantity]': '1',
      success_url: `${baseUrl}/dashboard?paid=1&invoice=${invoiceId}`,
      cancel_url: `${baseUrl}/dashboard?paid=0`,
      'metadata[invoice_id]': String(invoiceId),
    });
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error?.message || 'Stripe checkout failed');
    db.prepare('update invoices set provider_ref=? where id=?').run(d.id, invoiceId);
    return { invoiceId, provider: 'stripe', checkoutUrl: d.url, amount, currency: cur };
  }

  // Razorpay Order
  if (chosen === 'razorpay' && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'content-type': 'application/json' },
      body: JSON.stringify({ amount: amount * 100, currency: cur === 'NPR' ? 'INR' : cur, receipt: ref, notes: { invoice_id: String(invoiceId) } }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error?.description || 'Razorpay order failed');
    db.prepare('update invoices set provider_ref=? where id=?').run(d.id, invoiceId);
    return { invoiceId, provider: 'razorpay', orderId: d.id, keyId: process.env.RAZORPAY_KEY_ID, amount, currency: cur };
  }

  // Khalti ePayment Initiate (Nepal)
  if (chosen === 'khalti' && process.env.KHALTI_SECRET_KEY) {
    const r = await fetch('https://a.khalti.com/api/v2/epayment/initiate/', {
      method: 'POST',
      headers: { Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        return_url: `${baseUrl}/billing/khalti/callback?invoice=${invoiceId}`,
        website_url: baseUrl || 'https://psm-app.example.com',
        amount: amount * 100,
        purchase_order_id: ref,
        purchase_order_name: `PSM APP ${plan} (${cycle})`,
      }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.detail || 'Khalti initiate failed');
    db.prepare('update invoices set provider_ref=? where id=?').run(d.pidx || ref, invoiceId);
    return { invoiceId, provider: 'khalti', checkoutUrl: d.payment_url, amount, currency: cur };
  }

  // eSewa ePay v2 (Nepal)
  if (chosen === 'esewa' && process.env.ESEWA_MERCHANT_CODE && process.env.ESEWA_SECRET_KEY) {
    const txUuid = `PSM-${invoiceId}-${Date.now()}`;
    const total = String(amount);
    const msg = `total_amount=${total},transaction_uuid=${txUuid},product_code=${process.env.ESEWA_MERCHANT_CODE}`;
    const sig = crypto.createHmac('sha256', process.env.ESEWA_SECRET_KEY).update(msg).digest('base64');
    const esewaBase = process.env.ESEWA_TEST === 'true' ? 'https://rc-epay.esewa.com.np' : 'https://epay.esewa.com.np';
    db.prepare('update invoices set provider_ref=? where id=?').run(txUuid, invoiceId);
    return {
      invoiceId,
      provider: 'esewa',
      esewaUrl: `${esewaBase}/api/epay/main/v2/form`,
      formFields: {
        amount: total,
        tax_amount: '0',
        total_amount: total,
        transaction_uuid: txUuid,
        product_code: process.env.ESEWA_MERCHANT_CODE,
        product_service_charge: '0',
        product_delivery_charge: '0',
        success_url: `${baseUrl}/billing/esewa/callback?invoice=${invoiceId}`,
        failure_url: `${baseUrl}/dashboard?paid=0`,
        signed_field_names: 'total_amount,transaction_uuid,product_code',
        signature: sig,
      },
      amount,
      currency: cur,
    };
  }

  // UPI / Bank Transfer Manual Payment (works immediately without gateway KYC)
  if (chosen === 'upi_manual') {
    const upiId = process.env.UPI_ID || 'your-upi-id@bank';
    const upiName = process.env.UPI_NAME || 'PSM APP';
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(upiName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(ref)}`;
    return { invoiceId, provider: 'upi_manual', ref, upiId, upiUri, amount, currency: cur };
  }

  // Fallback / Demo Instant Checkout URL
  return {
    invoiceId,
    provider: 'manual_demo',
    ref,
    amount,
    currency: cur,
    demoConfirmUrl: `/billing/demo-confirm?invoice=${invoiceId}`,
    message: 'Payment gateway keys not configured; use UPI Manual or mark paid in /superadmin.',
  };
}

// Stripe Webhook
router.post('/webhook/stripe', (req, res) => {
  const ev = req.body || {};
  if (ev.type === 'checkout.session.completed' && ev.data?.object?.metadata?.invoice_id) {
    try { activatePlan(Number(ev.data.object.metadata.invoice_id), ev.data.object.id); } catch (e) { console.error(e.message); }
  }
  res.json({ received: true });
});

// Razorpay Webhook
router.post('/webhook/razorpay', (req, res) => {
  const sig = req.get('x-razorpay-signature') || '';
  if (process.env.RAZORPAY_WEBHOOK_SECRET) {
    const want = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(req.raw || '').digest('hex');
    if (sig !== want) return res.sendStatus(401);
  }
  const ev = req.body || {};
  const invId = ev.payload?.payment?.entity?.notes?.invoice_id;
  if (ev.event === 'payment.captured' && invId) {
    try { activatePlan(Number(invId), ev.payload.payment.entity.id); } catch (e) { console.error(e.message); }
  }
  res.json({ ok: true });
});

// Khalti callback
router.get('/billing/khalti/callback', async (req, res) => {
  const invId = Number(req.query.invoice);
  if (req.query.status === 'Completed' && invId) {
    try { activatePlan(invId, req.query.pidx || req.query.transaction_id); } catch {}
  }
  res.redirect('/dashboard');
});

// eSewa callback
router.get('/billing/esewa/callback', (req, res) => {
  const invId = Number(req.query.invoice);
  try {
    const decoded = req.query.data ? JSON.parse(Buffer.from(String(req.query.data), 'base64').toString('utf8')) : {};
    if (decoded.status === 'COMPLETE' && invId) activatePlan(invId, decoded.transaction_code || decoded.transaction_uuid);
  } catch {}
  res.redirect('/dashboard');
});

// Submit UTR / Bank / UPI Reference for Super Admin approval
router.post('/billing/submit-utr', (req, res) => {
  const { invoiceId, utr } = req.body || {};
  const ref = String(utr || '').trim().slice(0, 80);
  if (!invoiceId || !ref) return res.status(400).json({ error: 'Enter UTR / Transaction reference' });
  db.prepare("update invoices set status='submitted', provider_ref=? where id=? and status='pending'").run(ref, Number(invoiceId));
  db.logAudit(0, 'billing', `UTR submitted for Invoice #${invoiceId}: ${ref}`);
  res.json({ ok: true });
});

// Demo/Test confirmation endpoint (when no live gateway keys are set)
router.post('/billing/demo-confirm', (req, res) => {
  if (process.env.ALLOW_DEMO_BILLING === 'false') return res.status(403).json({ error: 'Demo billing disabled in production' });
  try {
    const inv = activatePlan(Number(req.body.invoiceId || req.query.invoice), 'DEMO-' + Date.now());
    res.json({ ok: true, invoice: inv });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

function receiptHtml(inv, org) {
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice #${inv.id}</title>
  <style>body{font:15px/1.5 system-ui,sans-serif;max-width:640px;margin:32px auto;padding:20px;color:#111}
  table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #333;padding:8px 10px;text-align:left}
  .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:12px}
  @media print{button{display:none}}</style></head><body>
  <div class="top"><div><h2 style="margin:0">PSM APP — TAX INVOICE / RECEIPT</h2><div>Personal Sales Management Platform</div></div>
  <div style="text-align:right"><b>Invoice #${inv.id}</b><br>Ref: ${esc(inv.provider_ref)}<br>Date: ${new Date(inv.created_at).toLocaleDateString()}</div></div>
  <p><b>Billed To:</b> ${esc(org ? org.name : 'Business #' + inv.org_id)}<br><b>Payment Method:</b> ${esc(inv.provider)}<br><b>Status:</b> ${esc(inv.status).toUpperCase()}</p>
  <table><tr><th>Description</th><th>Duration</th><th>Amount</th></tr>
  <tr><td>PSM APP — ${esc(inv.plan).toUpperCase()} Subscription</td><td>${inv.period_days} days</td><td>${esc(inv.currency)} ${inv.amount}</td></tr>
  </table>
  <button onclick="window.print()" style="padding:10px 16px;cursor:pointer">Print / Save as PDF</button>
  </body></html>`;
}

module.exports = { router, PLAN_PRICES, createCheckout, activatePlan, receiptHtml };
