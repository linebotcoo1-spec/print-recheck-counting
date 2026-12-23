// GET /api/round-lines?id=RC26-00011  →  Item + Location + OnHand ของทุก Line ในใบ (ที่ยังไม่นับขึ้นก่อน)
import { LINES as L, ROUNDS as R } from "./_lib/config.js";
import { HttpError, dvGet, dvGetAll, handle, odataStr, param, shown } from "./_lib/dataverse.js";
import { locationFinder } from "./_lib/locations.js";
import { roundStatus } from "./_lib/round-status.js";

const byText = (a, b) => a.localeCompare(b, "th", { numeric: true });

export default handle(async (query) => {
  const id = param(query, "id");
  if (!id) throw new HttpError(400, "ไม่ได้ระบุ RoundId (?id=...)");

  const round = await findRound(id);
  if (!round) throw new HttpError(404, "ไม่พบ RoundId: " + id);

  const [rows, findLocation] = await Promise.all([
    findLines(id),
    locationFinder(shown(round, R.WAREHOUSE) || "")
  ]);
  const lines = rows.map((r) => ({
    item:     String(shown(r, L.ITEM) ?? ""),
    location: findLocation(shown(r, L.INVENTDIM)),
    onHand:   r[L.ON_HAND] ?? null,             // null = ไม่มีข้อมูล (ต่างจาก 0)
    counted:  r[L.IS_COUNTED] === true          // ค่าว่างถือว่ายังไม่นับ
  }));
  lines.sort((a, b) =>
    Number(a.counted) - Number(b.counted) || byText(a.location, b.location) || byText(a.item, b.item));

  const openLines = lines.filter((l) => !l.counted).length;
  return {
    roundId:     round[R.ROUND_ID],
    description: round[R.DESCRIPTION] || "",
    status:      roundStatus(lines.length, openLines),
    totalLines:  lines.length,
    openLines,
    lines
  };
});

async function findRound(id) {
  const filter = `${R.ROUND_ID} eq '${odataStr(id)}'`;
  const url = R.TABLE + "?$select=" + [R.ROUND_ID, R.DESCRIPTION, R.WAREHOUSE].join(",") +
              "&$top=1&$filter=" + encodeURIComponent(filter);
  return (await dvGet(url)).value[0];
}

function findLines(id) {
  const filter = `${L.ROUND_ID} eq '${odataStr(id)}'`;
  return dvGetAll(L.TABLE + "?$select=" + [L.ITEM, L.INVENTDIM, L.IS_COUNTED, L.ON_HAND].join(",") +
                  "&$filter=" + encodeURIComponent(filter));
}
