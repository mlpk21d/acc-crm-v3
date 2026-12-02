-- Legacy cabinet prices used a percentage before rounding the line or subtotal.
ALTER TABLE public.jk_room_cabinet_items
 ADD COLUMN legacy_discount_basis_points integer CHECK (legacy_discount_basis_points BETWEEN 0 AND 10000);
