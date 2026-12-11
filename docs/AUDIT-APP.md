# Audit ui/app.js — inventory για split σε modules

Σύνολο γραμμών: 1950· top-level δηλώσεις: 165

| γραμμές | όνομα | domain | μέγεθος |
|---|---|---|---|
| 20-20 | `app` | viewer | 1 |
| 21-23 | `overlayRoot` | viewer | 3 |
| 24-24 | `adapter` | other | 1 |
| 25-25 | `store` | other | 1 |
| 26-26 | `mutCount` | viewer | 1 |
| 27-39 | `bump` | viewer | 13 |
| 40-45 | `parseSource` | render | 6 |
| 46-60 | `runShareExport` | flows | 15 |
| 61-68 | `consumeDeepLink` | render | 8 |
| 69-84 | `runAutoBackup` | flows | 16 |
| 85-85 | `prefs` | other | 1 |
| 86-86 | `world` | music-ui | 1 |
| 87-90 | `MUSIC_CHANNELS` | theme | 4 |
| 91-95 | `themeMode` | theme | 5 |
| 96-100 | `channelsFor` | player | 5 |
| 101-111 | `applyTheme` | viewer | 11 |
| 112-118 | `rekind` | other | 7 |
| 119-133 | `fix` | other | 15 |
| 134-143 | `cfix` | other | 10 |
| 144-144 | `drawerOpen` | drawer | 1 |
| 145-145 | `query` | other | 1 |
| 146-146 | `feedKind` | other | 1 |
| 147-147 | `queue` | other | 1 |
| 148-148 | `openCab` | drawer | 1 |
| 149-149 | `cursors` | hub-feed | 1 |
| 150-150 | `bag` | hub-feed | 1 |
| 151-152 | `feedIO` | hub-feed | 2 |
| 153-153 | `esc` | render | 1 |
| 154-154 | `P` | other | 1 |
| 155-155 | `LIB_BASE` | other | 1 |
| 156-160 | `conv` | other | 5 |
| 161-161 | `creator` | other | 1 |
| 162-162 | `catName` | other | 1 |
| 163-163 | `colName` | other | 1 |
| 164-164 | `inCol` | other | 1 |
| 165-165 | `isMedia` | other | 1 |
| 166-171 | `cleanTitle` | render | 6 |
| 172-175 | `shortUrl` | render | 4 |
| 176-176 | `ICON_MENU` | render | 1 |
| 177-177 | `ICON_SEARCH` | render | 1 |
| 178-178 | `ICON_FILM` | render | 1 |
| 179-179 | `ICON_IMG` | render | 1 |
| 180-180 | `ICON_STAR` | render | 1 |
| 181-181 | `ICON_FS` | render | 1 |
| 182-182 | `ICON_SHARE` | render | 1 |
| 183-183 | `ICON_PLUS` | render | 1 |
| 184-184 | `ICON_BACK` | render | 1 |
| 185-185 | `ICON_SUN` | render | 1 |
| 186-186 | `ICON_MOON` | render | 1 |
| 187-187 | `ICON_BOOKMARK` | render | 1 |
| 188-188 | `ICON_NOTE` | render | 1 |
| 189-189 | `ICON_COL` | render | 1 |
| 190-190 | `ICON_UPDATE` | render | 1 |
| 191-192 | `ICON_CLOCK` | render | 2 |
| 193-193 | `shuffle` | hub-feed | 1 |
| 194-198 | `matches` | other | 5 |
| 199-202 | `feedCreators` | hub-feed | 4 |
| 203-210 | `itemsOf` | hub-feed | 8 |
| 211-221 | `nextFeed` | hub-feed | 11 |
| 222-226 | `resetFeed` | hub-feed | 5 |
| 227-227 | `favCount` | viewer | 1 |
| 228-228 | `closeSearch` | other | 1 |
| 229-230 | `goHub` | hub-feed | 2 |
| 231-369 | `render` | hub-feed | 139 |
| 370-370 | `VISUAL_CABS` | drawer | 1 |
| 371-376 | `cabinet` | player | 6 |
| 377-390 | `hubView` | hub-feed | 14 |
| 391-395 | `linkBar` | hub-feed | 5 |
| 396-412 | `slotHTML` | render | 17 |
| 413-462 | `mountHub` | hear | 50 |
| 463-569 | `bindSlots` | viewer | 107 |
| 570-589 | `tileHTML` | render | 20 |
| 590-606 | `creatorSpace` | hub-feed | 17 |
| 607-626 | `mountSpace` | viewer | 20 |
| 627-642 | `collectionView` | hub-feed | 16 |
| 643-652 | `saveSheetHTML` | render | 10 |
| 653-666 | `catPanelView` | hub-feed | 14 |
| 667-684 | `viewerView` | viewer | 18 |
| 685-702 | `bindHoldSpeed` | viewer | 18 |
| 703-734 | `bindGestures` | viewer | 32 |
| 735-760 | `bindResume` | hear | 26 |
| 761-958 | `wire` | player | 198 |
| 959-963 | `ocrItem` | viewer | 5 |
| 964-974 | `attachOcrLink` | viewer | 11 |
| 975-1014 | `openEditMeta` | viewer | 40 |
| 1015-1038 | `runIntegrity` | viewer | 24 |
| 1039-1075 | `runLinkTool` | viewer | 37 |
| 1076-1076 | `say` | viewer | 1 |
| 1077-1082 | `progress` | viewer | 6 |
| 1083-1089 | `progress2` | viewer | 7 |
| 1090-1105 | `ask` | viewer | 16 |
| 1106-1123 | `deleteCreator` | render | 18 |
| 1124-1146 | `moveCreator` | render | 23 |
| 1147-1219 | `startImport` | other | 73 |
| 1220-1245 | `exportMedia` | player | 26 |
| 1246-1268 | `exportBackup` | viewer | 23 |
| 1269-1292 | `importBackup` | viewer | 24 |
| 1293-1311 | `migratePosters` | viewer | 19 |
| 1312-1330 | `migrateOcr` | viewer | 19 |
| 1331-1350 | `migrateDurations` | viewer | 20 |
| 1351-1380 | `consumeShare` | flows | 30 |
| 1381-1386 | `AppP` | hear | 6 |
| 1387-1387 | `ICON_PLAY` | render | 1 |
| 1388-1388 | `ICON_PAUSE` | render | 1 |
| 1389-1389 | `ICON_PREV` | render | 1 |
| 1390-1390 | `ICON_NEXT` | render | 1 |
| 1391-1391 | `ICON_BACK10` | viewer | 1 |
| 1392-1392 | `ICON_FWD10` | viewer | 1 |
| 1393-1393 | `ICON_SHUF` | render | 1 |
| 1394-1394 | `ICON_REP` | render | 1 |
| 1395-1395 | `ICON_HEART` | render | 1 |
| 1396-1396 | `NOTE_SVG` | other | 1 |
| 1397-1397 | `ICON_MUSIC` | render | 1 |
| 1398-1398 | `Q` | player | 1 |
| 1399-1399 | `seekDrag` | player | 1 |
| 1400-1400 | `qSig` | player | 1 |
| 1401-1401 | `durCache` | player | 1 |
| 1402-1402 | `sleepTimer` | other | 1 |
| 1403-1403 | `Pl` | other | 1 |
| 1404-1404 | `ICON_DIAL` | render | 1 |
| 1405-1405 | `switching` | other | 1 |
| 1406-1406 | `WORLDS` | player | 1 |
| 1407-1416 | `renderWorldHTML` | viewer | 10 |
| 1417-1453 | `switchWorld` | player | 37 |
| 1454-1460 | `exportAudioHTML` | music-ui | 7 |
| 1461-1468 | `mergeHTML` | music-ui | 8 |
| 1469-1480 | `mergeArtists` | music-ui | 12 |
| 1481-1489 | `toggleStar` | player | 9 |
| 1490-1496 | `bindMusic` | music-ui | 7 |
| 1497-1506 | `selLabel` | music-ui | 10 |
| 1507-1507 | `EQ_FREQS` | hear | 1 |
| 1508-1516 | `hearPanel` | hear | 9 |
| 1517-1537 | `applyHear` | player | 21 |
| 1538-1538 | `lastNotify` | other | 1 |
| 1539-1566 | `listenTick` | player | 28 |
| 1567-1568 | `listenTimer` | hear | 2 |
| 1569-1586 | `musicSettingsHTML` | player | 18 |
| 1587-1617 | `musicWorld` | player | 31 |
| 1618-1618 | `shuffleArr` | player | 1 |
| 1619-1619 | `allAudio` | player | 1 |
| 1620-1624 | `audioContext` | player | 5 |
| 1625-1625 | `markPlayed` | player | 1 |
| 1626-1627 | `MUS_EL` | other | 2 |
| 1628-1628 | `musSeeking` | player | 1 |
| 1629-1633 | `remoteUpdate` | player | 5 |
| 1634-1634 | `musItem` | player | 1 |
| 1635-1635 | `musDur` | player | 1 |
| 1636-1652 | `musLoad` | player | 17 |
| 1653-1659 | `musPlay` | player | 7 |
| 1660-1663 | `musPause` | player | 4 |
| 1664-1668 | `musToggle` | player | 5 |
| 1669-1684 | `musSeek` | player | 16 |
| 1685-1691 | `musStep` | player | 7 |
| 1692-1703 | `musState` | player | 12 |
| 1704-1711 | `musMeta` | player | 8 |
| 1712-1727 | `playContext` | player | 16 |
| 1728-1747 | `KA0` | player | 20 |
| 1748-1748 | `curDur` | player | 1 |
| 1749-1756 | `paintSeek` | player | 8 |
| 1757-1781 | `updatePlayerDOM` | player | 25 |
| 1782-1791 | `renderQueue` | player | 10 |
| 1792-1797 | `renderRecent` | player | 6 |
| 1798-1818 | `musicScreen` | player | 21 |
| 1819-1828 | `miniBarHTML` | player | 10 |
| 1829-1950 | `wirePlayer` | player | 122 |

## Σύνολα ανά domain (σειρά εξαγωγής)

- **player**: 715 γραμμές
- **viewer**: 489 γραμμές
- **hub-feed**: 240 γραμμές
- **render**: 139 γραμμές
- **other**: 136 γραμμές
- **hear**: 94 γραμμές
- **flows**: 61 γραμμές
- **music-ui**: 45 γραμμές
- **theme**: 9 γραμμές
- **drawer**: 3 γραμμές

## Κανόνες εξαγωγής

- Κάθε module ολόκληρο αρχείο· όχι string-anchor patches μέσα σε μονόλιθο.
- Κοινή κατάσταση (store/prefs/world/viewer/Q/PS) μένει σε ui/state.js· τα modules την εισάγουν, δεν την αντιγράφουν.
- Σειρά: player → hear → music-ui → viewer → hub-feed → flows → drawer → theme → render/orchestrator.
- Κάθε βήμα: lint + node tests πράσινα πριν την επόμενη εξαγωγή· τοπικά commits μέχρι νεοτέρας.
- Κυκλικές εισαγωγές απαγορεύονται· ο orchestrator εισάγει modules, όχι αντίστροφα.
