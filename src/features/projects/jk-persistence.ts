import "server-only";
import type {PoolClient} from "pg";
import {z} from "zod";
import {jkDiscountedCents} from "./jk-model";

const cabinetSchema=z.object({
 price_item_id:z.uuid().nullable(),item:z.string().trim().min(1).max(150),
 description:z.string().trim().max(2000),hinge_direction:z.enum(["","L","R"]),
 quantity:z.number().int().min(1).max(10000),custom:z.boolean(),
 price:z.number().finite().min(0).max(99999999).optional(),
 savedLegacyItemId:z.uuid().optional()
});
export const configSchema=z.object({
 projectId:z.uuid(),roomId:z.uuid(),
 assemblyCount:z.number().int().min(0).max(10000),
 items:z.array(cabinetSchema).max(250)
});
export const jkDraftSchema=configSchema.omit({projectId:true,roomId:true});

// Caller authorizes the admin and owns BEGIN/COMMIT so room and cabinets save together.
export async function persistJkConfiguration(client:PoolClient,v:z.infer<typeof configSchema>){
  const room=await client.query<{manufacturer:string|null}>(`SELECT r.manufacturer FROM public.project_rooms r
   JOIN public.projects p ON p.id=r.project_id
   WHERE r.id=$1 AND r.project_id=$2 AND p.deleted_at IS NULL FOR UPDATE OF r`,[v.roomId,v.projectId]);
  if(!room.rows[0] || room.rows[0].manufacturer!=="J&K") throw new Error("J&K configuration requires a J&K room.");
  const legacyItems = v.items.some(item => item.savedLegacyItemId)
    ? (await client.query<{
        id:string; item:string; description:string|null; price_item_id:string|null;
        unit_price:string; custom:boolean; legacy_discount_basis_points:number;
      }>(`SELECT id,item,description,price_item_id,unit_price::text,custom,legacy_discount_basis_points
         FROM public.jk_room_cabinet_items WHERE room_id=$1 AND legacy_discount_basis_points IS NOT NULL`,
      [v.roomId])).rows
    : [];
  const legacyById = new Map(legacyItems.map(item => [item.id, item]));
  const prepared=[];
  for(const item of v.items) {
   let price:number;
   let catalogId:string|null=null;
   let discountBasisPoints:number|null=null;
   if(item.savedLegacyItemId) {
    const legacy=legacyById.get(item.savedLegacyItemId);
    if(!legacy) throw new Error("Saved cabinet is unavailable.");
    legacyById.delete(legacy.id);
    price=Math.round(Number(legacy.unit_price)*100);
    catalogId=legacy.price_item_id;
    discountBasisPoints=legacy.legacy_discount_basis_points;
    item.item=legacy.item;
    item.description=legacy.description??"";
    item.custom=legacy.custom;
   } else if(item.custom) {
    if(item.price_item_id!==null) throw new Error("Custom items cannot reference a catalog item.");
    if(item.price===undefined) throw new Error("Custom item price is required.");
    price=Math.round(item.price*100);
   } else {
    if(!item.price_item_id) throw new Error("Catalog item is required.");
    const found=await client.query<{price:string;item:string;description:string|null}>(`SELECT price::text,item,description
     FROM public.jk_price_items WHERE id=$1 AND active=true`,[item.price_item_id]);
    if(!found.rows[0]) throw new Error("Catalog item is unavailable.");
    const raw=found.rows[0];
    price=Math.round(Number(raw.price)*100);
    catalogId=item.price_item_id;
    item.item=raw.item;
    item.description=raw.description??"";
   }
   if(!Number.isSafeInteger(price)||price<0) throw new Error("Invalid price.");
   const discounted=jkDiscountedCents(price/100,discountBasisPoints??0);
   prepared.push({item,catalogId,price,discounted,discountBasisPoints});
  }
  await client.query(`INSERT INTO public.jk_room_configs(room_id,assembly_count,locked,updated_at)
   VALUES($1,$2,true,now()) ON CONFLICT(room_id)
   DO UPDATE SET assembly_count=excluded.assembly_count,locked=true,updated_at=now()`,[v.roomId,v.assemblyCount]);
  await client.query("DELETE FROM public.jk_room_cabinet_items WHERE room_id=$1",[v.roomId]);
  for(let i=0;i<prepared.length;i++){
   const p=prepared[i];
   await client.query(`INSERT INTO public.jk_room_cabinet_items
    (room_id,price_item_id,item,description,hinge_direction,unit_price,discounted_price,quantity,custom,sort_order,
     id,legacy_discount_basis_points)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,coalesce($11::uuid,gen_random_uuid()),$12)`,
    [v.roomId,p.catalogId,p.item.item,p.item.description,p.item.hinge_direction,
     (p.price/100).toFixed(2),(Math.round(p.discounted)/100).toFixed(2),p.item.quantity,p.item.custom,i+1,
     p.item.savedLegacyItemId??null,p.discountBasisPoints]);
  }
  const totalCents=Math.round(prepared.reduce((sum,p)=>sum+p.discounted*p.item.quantity,0))+v.assemblyCount*2000;
  if(!Number.isSafeInteger(totalCents)) throw new Error("Invalid configuration total.");
  // Match the legacy CRM: a configured J&K room gets its cost from the cabinet total.
  // Preserve any existing manufacturer discount independently.
  await client.query(`INSERT INTO public.project_room_financials(room_id,room_cost,manufacturer_discount)
   VALUES($1,$2,0) ON CONFLICT(room_id) DO UPDATE SET room_cost=excluded.room_cost,updated_at=now()`,
   [v.roomId,(totalCents/100).toFixed(2)]);
 return {total:(totalCents/100).toFixed(2)};
}
