export const NA = 'NA'; // jawaban "Tidak ada"

export function hitungSkor(indikator, jawaban) {
  let sumBobot = 0, sumNilai = 0, temuan = 0, terjawab = 0;
  for (const i of indikator) {
    const j = jawaban[i.id];
    if (j === undefined) continue;
    terjawab++;
    if (j === NA) continue;
    const o = i.opsi.find((x) => x.id === j);
    if (!o) continue;
    sumBobot += i.bobot;
    sumNilai += o.skor * i.bobot;
    if (o.is_temuan) temuan++;
  }
  return {
    skor: sumBobot ? Math.round((sumNilai / sumBobot) * 100) / 100 : null,
    temuan,
    terjawab,
    total: indikator.length,
  };
}

export function kategoriDari(skor, daftar = []) {
  if (skor == null) return null;
  return [...daftar].sort((a, b) => b.batas_min - a.batas_min).find((k) => skor >= k.batas_min) ?? null;
}