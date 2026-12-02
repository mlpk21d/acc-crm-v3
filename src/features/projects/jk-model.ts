export type JkSelection={price_item_id:string|null;item:string;description:string;hinge_direction:""|"L"|"R";quantity:number;custom:boolean;price:number;savedLegacyItemId?:string;legacyDiscountBasisPoints?:number};
export type JkDraft={items:JkSelection[];assemblyCount:number};
export function jkDiscountedCents(price:number, legacyDiscountBasisPoints=0){
 return Math.round(price*100)*(10000-legacyDiscountBasisPoints)/10000;
}
export function jkTotalCents(config:JkDraft){
 return Math.round(config.items.reduce((sum,item)=>sum+jkDiscountedCents(item.price,item.legacyDiscountBasisPoints)*item.quantity,0))+config.assemblyCount*2000;
}
