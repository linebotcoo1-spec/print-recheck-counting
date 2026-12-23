// กติกาสถานะของใบ Recheck — ใช้ทั้งหน้ารายการและหน้า detail
// มี Line ที่ยังไม่นับแม้แต่ Line เดียว = ยังไม่เสร็จ
// ตั้งใจไม่ดู "ถูกแทนด้วยรอบใหม่" (superseded): ใบเก่าที่ไม่ได้นับจะเหลืองค้างไว้
export function roundStatus(totalLines, openLines) {
  if (!totalLines) return "empty";
  return openLines ? "open" : "done";
}
