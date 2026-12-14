# Coach Hire Direct website

Plain HTML site with one small JavaScript function for the quote form.

- `index.html`, `privacy.html`: the pages
- `api/quote.js`: runs on Vercel at `/api/quote` and emails each quote request to the office through Resend
- `vercel.json`: runs the function in Vercel's Dublin region

## Settings (Vercel > Project > Settings > Environment Variables)

| Name | Value |
|---|---|
| RESEND_API_KEY | API key from resend.com |
| QUOTE_TO_EMAIL | info@nolancoaches.ie |
| QUOTE_FROM_EMAIL | Coach Hire Direct <quotes@coachhiredirect.ie> |
| CUSTOMER_CONFIRMATION | on (optional: emails the customer a confirmation) |

Redeploy after adding or changing settings.
