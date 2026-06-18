# PvA Hide Entity Algorithm

Tujuan: saat user hide salah satu entitas (`RP Awal`, `RP Update`, `LHP`), baris hanya hilang jika tidak punya data visible lain.

## Input per baris

- `hasAwal = row[1] !== "—"`
- `hasUpdate = row[3] !== "—"`
- `hasLhp = row[5] !== "—"`

## Visibility dari toggle

- `showAwal = !hideAwalMeta`
- `showUpdate = !hideUpdateMeta`
- `showLhp = !hideLhpMeta`

## Rule keep/drop baris

Baris **keep** jika minimal ada 1 entitas yang:

1. masih visible, dan
2. memang punya data di baris tersebut.

Formula:

```ts
keepRow = (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
```

Jika `keepRow === false`, maka baris di-drop.

## Intuisi

- Hide `RP Awal` -> baris `Awal-only` hilang, tapi baris yang masih punya `Update` atau `LHP` tetap tampil.
- Hide `LHP` -> baris `LHP-only` hilang, tapi baris yang masih punya `Awal` atau `Update` tetap tampil.
- Hide kombinasi -> baris tampil hanya jika masih punya entitas lain yang belum di-hide.
