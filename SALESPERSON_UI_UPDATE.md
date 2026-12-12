# Salesperson UI update
Base: Admin-Updated archive, overlaid Proforma/Staff fixes, Lead/Profile/Period updates and latest Dashboard.jsx. Sales Automation reference: client/src/index.css, AppLayout.jsx and SalesPortal.jsx.
Role-scoped shared styling covers the salesperson workspace and its existing routes, with Qiro branding. No Sales Automation business workflow was imported. Existing salesperson profile route remains intact.
Run npm ci in frontend and backend, configure local .env from examples, and apply previous SQL migrations if not already applied. Browser and database testing required.

Admin CSS and dropdown CSS restored byte-for-byte. Salesperson-only selectors live in sales.css. Shared shell changes are role-conditional; prior Admin revenue fixes retained. No runtime verification performed.
