# TheTipsFootball Arşiv

Kişisel kullanım için FootInsights tahmin arşivi aracı: **Arşiv Filtre**, **Arşiv Filtreler**, **Manuel Kuponlar**.

## Nasıl çalışır
- `docs/` — uygulamanın kendisi (GitHub Pages'te yayınlanır).
- `scripts/update-data.mjs` — veri robotu. Yalnız FootInsights'tan okur:
  - Geçmiş tahmin CSV'si (<https://footinsights.com/data/predictions.csv>, CC BY 4.0) → `docs/data/history.json` (yayın sırasında üretilir, depoya kaydedilmez)
  - Tahmin sayfasındaki biten maçların **yalnız skorları** → `docs/data/results.json`
  - Tahminler ve Trust değerleri bu depoya veya yayına konmaz.
- `.github/workflows/veri.yml` — robot 2 saatte bir çalışır ve sayfayı yayınlar.

## Telefonda kalanlar
- Yaklaşan maçlar ve Trust: uygulamadaki **Veriyi güncelle** ile Safari web arşivinden yüklenir, yalnız o cihazda saklanır.
- Kuponlar ve filtreler: o cihazın tarayıcısında saklanır. **Manuel Kuponlar → Yedekleme** ile yedek alınır.

## Hesaplamalar
`docs/engine.js`, TheTipsFootball f828546 kaynağındaki `lib/match-archive.ts`, `lib/foot-insights.ts`, `lib/public-pages.ts`, `lib/foot-coupons.ts`, `lib/daily-tip.ts` (Wilson) ve `lib/foot-labels.ts` dosyalarının birebir derlenmiş halidir. Eşleşme puanı kazanma olasılığı değildir.

Veri kaynağı: FootInsights (CC BY 4.0).
