export const homeCategories = {
  "Kitchen": ["Drinking glasses","Wine glasses","Mugs","Dinner plates","Side plates","Bowls","Forks","Knives","Spoons","Cooking utensils","Pots","Pans","Cutting boards","Can opener"],
  "Bedroom": ["Fitted sheets","Flat sheets","Pillowcases","Pillows","Duvets","Blankets","Mattress protectors","Hangers","Lamps"],
  "Living room": ["TV remote","Throw pillows","Throw blankets","Lamps","Coffee table","Decorative items"],
  "Bathroom": ["Bath towels","Hand towels","Washcloths","Bath mats","Hair dryer"],
  "Dining room": ["Dining chairs","Table mats","Serving dishes","Tablecloth"],
  "Laundry & utility": ["Vacuum","Broom","Mop","Iron","Ironing board","Laundry basket"],
  "Other": ["Keys (count only)"],
} as const;
export type HomeArea=keyof typeof homeCategories;
export const conditions = ["Good","Damaged","Missing","Not checked"] as const;
export type Condition=typeof conditions[number];
export type HomeItem={category:string;name:string;quantity:number|null;expected:number|null;condition:Condition;notes:string};
export type HomeReport={id:number;property_id:number|null;employee_id:number|null;schedule_id:number|null;inspection_date:string;created_at:string;items:HomeItem[];notes:string;has_photo:boolean;property_name:string;employee_name:string};

export function isHomeArea(value:unknown):value is HomeArea {
  return typeof value==="string"&&Object.hasOwn(homeCategories,value);
}
export function areaLabel(area:HomeArea,room:string=""):string {
  if(!isHomeArea(area))throw new Error("Select an inventory area.");
  const name=room.trim().replace(/\s+/g," ");
  if(name.length>40)throw new Error("Area name must be 40 characters or fewer.");
  return name?`${area} — ${name}`:area;
}
export function initialAreaItems(area:HomeArea,room=""):HomeItem[] {
  const category=areaLabel(area,room);
  return homeCategories[area].map(name=>({category,name,quantity:null,expected:null,condition:"Not checked",notes:""}));
}
export function countItemsForSave(items:HomeItem[]):HomeItem[] {
  return items.filter(i=>i.condition!=="Not checked"||i.expected!==null||i.notes.trim());
}
export function reportAreas(items:HomeItem[]):string[] {
  return [...new Set(items.map(i=>i.category))];
}
export function reportAreaTitle(items:HomeItem[]):string {
  const areas=reportAreas(items);
  return areas.length===1?areas[0]:"Multiple areas";
}
export function reportCounts(items:HomeItem[]) {
  return {checked:items.filter(i=>i.condition!=="Not checked").length,issues:items.filter(i=>i.condition==="Missing"||i.condition==="Damaged").length};
}
function count(value:unknown): number|null {
  if(value===null||value===undefined||value==="")return null;
  if(typeof value!=="number"||!Number.isInteger(value)||value<0||value>9999)throw new Error("Invalid item quantity.");
  return value;
}
export function validateHomeItems(raw:unknown):HomeItem[] {
  if(!Array.isArray(raw)||raw.length<1||raw.length>100)throw new Error("Submit between 1 and 100 inventory items.");
  const seen=new Set<string>();
  const result=raw.map((item)=>{
    if(!item||typeof item!=="object")throw new Error("Invalid item.");
    const name=typeof item.name==="string"?item.name.trim():"";
    const category=typeof item.category==="string"?item.category.trim():"";
    const notes=typeof item.notes==="string"?item.notes.trim():"";
    if(!name||name.length>100||!category||category.length>60||notes.length>300||!conditions.includes(item.condition))throw new Error("Invalid item details.");
    const key=(category+"|"+name).toLowerCase();
    if(seen.has(key))throw new Error("Duplicate item: "+name);
    seen.add(key);
    const quantity=count(item.quantity);
    const expected=count(item.expected);
    if(item.condition!=="Not checked"&&quantity===null)throw new Error("Enter the observed count for "+name+".");
    if(item.condition==="Not checked"&&quantity!==null)throw new Error("Unchecked items cannot have an observed count.");
    if(item.condition==="Good"&&(quantity===0||(expected!==null&&quantity!==null&&quantity<expected)))throw new Error("Review missing quantities for "+name+".");
    if(item.condition==="Damaged"&&quantity===0)throw new Error("A damaged item must be present: "+name+".");
    return {name,category,quantity,expected,condition:item.condition as Condition,notes};
  });
  if(!result.some(i=>i.condition!=="Not checked"))throw new Error("Inspect at least one item before saving.");
  return result;
}
/** New submissions must contain exactly the selected area, including optional room label.
 * Existing multi-area reports are left untouched and may still be exported. */
export function validateAreaInspection(raw:unknown,area:unknown,room:unknown):HomeItem[] {
  if(!isHomeArea(area)||typeof room!=="string")throw new Error("Select one inventory area before saving. Refresh the page if needed.");
  const label=areaLabel(area,room);
  const items=validateHomeItems(raw);
  if(items.some(item=>item.category!==label))throw new Error("Only items from the selected area can be saved together.");
  return items;
}
