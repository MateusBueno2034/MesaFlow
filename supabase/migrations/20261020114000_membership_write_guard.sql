-- Membership creation must be introduced by a reviewed invitation flow.
-- Direct inserts could otherwise assign owner privileges to an arbitrary user.
revoke insert on public.company_members from authenticated;
