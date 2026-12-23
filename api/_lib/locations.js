// หา Location จาก inventDimId สำหรับหน้าสถานะ
// (ใบพิมพ์มีโค้ดของตัวเองใน api/round.js — แยกกันไว้เพื่อไม่ให้แก้หน้านี้แล้วกระทบการพิมพ์)
import INVENTDIM from "./inventdim.js";

// "HO" / "ho" / "HO, 01" → "HO"
const warehouseCode = (warehouse) => String(warehouse).trim().split(/[\s,]+/)[0].toUpperCase();

// คืนฟังก์ชัน inventDimId → Location ของคลังนี้ ("" = ไม่พบ)
export async function locationFinder(warehouse) {
  const load = INVENTDIM[warehouseCode(warehouse)];
  if (!load) return () => "";

  const { default: dims } = await load();
  return (inventDimId) => {
    const key = String(inventDimId ?? "").trim().replace(/^#/, "").toUpperCase();
    const found = dims[key];
    return (found && found[0]) || "";
  };
}
