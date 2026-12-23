// GET /api/round-statuses?q=คำค้น&open=1  →  สถานะการนับของ Recheck Round (ใหม่ → เก่า)
//   open=1 = เฉพาะใบที่ยังไม่เสร็จ (หาจากทุกใบ ไม่ใช่แค่ 50 ใบล่าสุด)
import { LINES as L, ROUNDS as R, SEARCH_TOP } from "./_lib/config.js";
import { dvGet, dvGetAll, handle, odataStr, param } from "./_lib/dataverse.js";
import { roundStatus } from "./_lib/round-status.js";

// ค่าว่างถือว่ายังไม่นับ
const NOT_COUNTED = `(${L.IS_COUNTED} eq false or ${L.IS_COUNTED} eq null)`;

// Dataverse เทียบข้อความแบบไม่สนตัวพิมพ์เล็ก/ใหญ่ ฝั่งนี้จึงต้องทำให้เหมือนกันก่อนจับคู่
const roundKey = (roundId) => String(roundId ?? "").trim().toUpperCase();

export default handle(async (query) => {
  const q = param(query, "q");
  const onlyOpen = param(query, "open") === "1";

  const openIds = onlyOpen ? await findOpenRoundIds() : null;
  if (openIds && !openIds.length) return { top: SEARCH_TOP, rows: [] };

  const rounds = await findRounds(q, openIds);
  const counts = await countLines(rounds.map((r) => r[R.ROUND_ID]).filter(Boolean));

  return {
    top: SEARCH_TOP,
    rows: rounds.map((r) => {
      const { total, open } = counts.get(roundKey(r[R.ROUND_ID])) || { total: 0, open: 0 };
      return {
        roundId:     r[R.ROUND_ID] || "",
        description: r[R.DESCRIPTION] || "",
        createdOn:   r[R.CREATED_ON] || null,
        status:      roundStatus(total, open),
        totalLines:  total,
        openLines:   open
      };
    })
  };
});

async function findOpenRoundIds() {
  const apply = `filter(${NOT_COUNTED})/groupby((${L.ROUND_ID}))`;
  const groups = await dvGetAll(L.TABLE + "?$apply=" + encodeURIComponent(apply));
  return groups.map((g) => g[L.ROUND_ID]).filter(Boolean);
}

async function findRounds(q, openIds) {
  const filters = [];
  if (R.ACTIVE_ONLY) filters.push("statecode eq 0");
  if (q) {
    const text = odataStr(q);
    filters.push(`(contains(${R.ROUND_ID},'${text}') or contains(${R.DESCRIPTION},'${text}'))`);
  }
  if (openIds) {
    // In นับเป็นเงื่อนไขเดียว จึงไม่ติดเพดาน 500 เงื่อนไขของ Dataverse เมื่อมีใบค้างจำนวนมาก
    filters.push(`Microsoft.Dynamics.CRM.In(PropertyName='${R.ROUND_ID}',PropertyValues=${JSON.stringify(openIds)})`);
  }

  let url = R.TABLE + "?$select=" + [R.ROUND_ID, R.DESCRIPTION, R.CREATED_ON].join(",") +
            "&$orderby=" + R.CREATED_ON + " desc&$top=" + SEARCH_TOP;
  if (filters.length) url += "&$filter=" + encodeURIComponent(filters.join(" and "));
  return (await dvGet(url)).value;
}

// ให้ Dataverse นับ Line ของทุกใบในคำขอเดียว → Map: RoundId → { total, open }
async function countLines(roundIds) {
  const counts = new Map();
  if (!roundIds.length) return counts;

  const inRounds = roundIds.map((id) => `${L.ROUND_ID} eq '${odataStr(id)}'`).join(" or ");
  const apply = `filter(${inRounds})/groupby((${L.ROUND_ID},${L.IS_COUNTED}),aggregate($count as lines))`;
  const groups = await dvGetAll(L.TABLE + "?$apply=" + encodeURIComponent(apply));

  for (const g of groups) {
    const key = roundKey(g[L.ROUND_ID]);
    const count = counts.get(key) || { total: 0, open: 0 };
    count.total += g.lines;
    if (g[L.IS_COUNTED] !== true) count.open += g.lines;
    counts.set(key, count);
  }
  return counts;
}
