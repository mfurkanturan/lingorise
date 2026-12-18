# LingoRise kod kuralları

Bu belge kuralların tek kaynağıdır. Kuralların çoğunu makine zorlar; makinenin göremediği birkaç kural yazılıdır ve review'da kontrol edilir.

## Nerede, ne zaman çalışır?

| An | Ne çalışır | Süre |
|---|---|---|
| Claude bir dosya yazınca | `.claude/hooks/lint-edited-file.mjs`: yalnız o dosyanın lint'i, baseline'a göre | birkaç sn |
| `git commit` öncesi | `.githooks/pre-commit`: dal kontrolü, repo hijyeni, stage'lenmemiş kod yok, typecheck, mimari, lint (paralel) | ~30 sn |
| Commit mesajı | `.githooks/commit-msg`: Conventional Commit biçimi, commit boyutu | anlık |
| `git push` öncesi | `.githooks/pre-push`: tüm testler + coverage tabanı | ~1 dk |
| PR | `.github/workflows/ci.yml`: hepsi + Android build, E2E; `.github/workflows/pr-rules.yml`: PR boyutu ve her commit mesajı (açıklama düzenlenince de çalışır) | CI |

Hook'lar `npm install` / `npm ci` sırasında `prepare` script'iyle etkinleşir (`git config core.hooksPath .githooks`).
Hook'ları atlamak (`--no-verify`) yasaktır; Claude için ayrıca izin listesinde engellidir.

## Yalnızca iyileşen baseline

Mevcut ihlaller `scripts/quality/eslint-baseline.json` dosyasında dosya ve kural bazında sayılıdır.

- Yeni kod kurallara tam uyar. Bir dosyadaki sayı baseline'ı aşarsa commit durur.
- Bir ihlal düzeltilince kontrol "baseline'ı daralt" der: `npm run lint:ratchet` çalıştırıp küçülen baseline'ı aynı commit'e ekle.
- Baseline büyütülmez. Tek istisna yeni bir kural eklemektir: `node scripts/checkLintBaseline.mjs --rebase`, ayrı bir commit'te ve gerekçesiyle.
- Temizlik sırası için `npm run quality:backlog`.

## A. Dil ve tipler
1. TypeScript `strict` açık kalır.
2. `any` yasak (`@typescript-eslint/no-explicit-any`).
3. `@ts-ignore` ve `@ts-nocheck` yasak; `@ts-expect-error` yalnızca açıklamayla.
4. Her `eslint-disable` yorumu bir gerekçe taşır: `// eslint-disable-next-line kural -- neden`. Kullanılmayan disable hata verir.
5. Kod, tanımlayıcılar, kod yorumları ve commit mesajları İngilizcedir. Kullanıcıya görünen metin yalnızca `src/i18n` altındadır.

## B. Boyut sınırları (`src/`, `src/content` hariç)
6. Dosya: en fazla 250 satır (boş satır ve yorum sayılmaz).
7. Fonksiyon: en fazla 80 satır.
8. Cyclomatic complexity: en fazla 15.
9. Parametre: en fazla 4; fazlası tek bir obje parametresi olur.
10. Blok derinliği: en fazla 3.
11. Satır: en fazla 120 karakter (metin, URL ve regex hariç).

## C. Mimari (`npm run check:architecture` ve ESLint)
12. Katmanlar arası import tablosu `scripts/checkArchitecture.ts` içindedir; dışına çıkılmaz.
13. Döngüsel import yasak.
14. İçerik verisi arayüze yalnızca application portları üzerinden gelir (`src/content/levels.ts` hariç).
15. Domain saftır: `Date.now()`, argümansız `new Date()` ve `Math.random()` domain'de kullanılmaz; zaman ve rastgelelik parametre olarak gelir.
16. Bir feature başka bir feature'ı import etmez; ortak parçalar `src/components` altına gider.
17. `UserData`'ya eklenen her alanın bir merge stratejisi vardır (typecheck zorlar: `PROGRESS_FIELD_STRATEGY`) ve normalizasyon + merge testi yazılır (review).

## D. React / React Native
18. `react-hooks/rules-of-hooks` ve `react-hooks/exhaustive-deps` hatadır.
19. Sabit stil değeri (`12`, `"row"`, `C.surface`, iki dalı da sabit olan `on ? C.primary : C.surface`) satır içinde yazılmaz, `StyleSheet.create` içindedir. Animasyon değeri (`anim.interpolate({ … })` argümanı dahil), hesaplanan ölçü ve veriden gelen renk (`C[key]`) satır içinde kalabilir.
20. Arayüzde `tr ? "…" : "…"` ya da `locale === "tr" ? "…" : "…"` ile iki sabit metin arasında seçim yapılmaz; metin `copy` üzerinden gelir. Kural yalnızca iki dalı da düz metin (tırnaklı ya da `${}` içermeyen şablon) olan seçimi yakalar; sayı seçmek ve yerelleştirilmiş veri alanı seçmek (`titleTr` / `titleEn`) serbesttir.

## E. Testler
21. Domain ve application coverage'ı `scripts/quality/coverage-baseline.json` altına düşmez (pre-push ve CI).
22. Her bug fix bir regresyon testi içerir (review).
23. Senkronize edilen her yeni alan için normalizasyon ve merge testi yazılır (bkz. 17).

## F. Commit
24. Biçim: `type(scope): özet`. Tipler: feat, fix, refactor, perf, test, docs, chore, ci, build, style, revert, content, a11y, release.
25. Başlık en fazla 72 karakter, İngilizce, emir kipinde.
26. Bir commit tek bir konudur (review).
27. Boyut: içerik, i18n, lock dosyası ve üretilmiş raporlar hariç 400 satırın üstü uyarı, 800 satırın üstü durur. Aşmak için mesaja `Size-Exception: <neden>` satırı eklenir.

## G. Dal ve PR
28. `main`'e doğrudan commit atılmaz; iş `feat/`, `fix/`, `chore/` dallarında yapılır.
29. PR en fazla 400 satırdır (aynı muafiyetlerle). Aşmak için PR açıklamasına `Size-Exception: <neden>` yazılır.
30. PR şablonu doldurulur: neden, nasıl test edildi, riskler.
31. PR, CI yeşilken ve review'dan sonra birleşir. Dal koruması GitHub ayarıdır (repo sahibi açar).

## H. Repo hijyeni (`npm run check:repo`)
32. Kökte yalnızca izin listesindeki girdiler takip edilir (`scripts/checkRepoRules.mjs`).
33. Log, ekran görüntüsü ve build çıktıları `.audit/runs/` altına ya da geçici klasöre yazılır.
34. Bilinçli kararlar `docs/quality/decisions.md` içindedir; aksi yönde değişiklik yapmadan önce oraya bakılır.

## Temizlik süreci
- **İzci kuralı:** Bir iş için dokunduğun dosyada, işinle ilgili olan en az bir baseline ihlalini de temizle (review).
- **Temizlik turları:** `npm run quality:backlog` çıktısındaki sırayla, her tur tek bir kural ya da tek bir alan, en fazla 400 satırlık bir PR.
- Her tur `npm run lint:ratchet` ile biter; baseline yalnızca küçülür.
