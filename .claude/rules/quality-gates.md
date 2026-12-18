# Kalite kapıları (Claude için)

Kuralların tamamı: `docs/quality/rules.md`. Bilinçli kararlar: `docs/quality/decisions.md`.

- Her dosya yazımından sonra lint hook'u çalışır. Hata dönerse bir sonraki adıma geçmeden düzelt; baseline'ı aşan ihlal bırakma.
- `git commit --no-verify`, `-n` ve `git push --no-verify` kullanma. Hook başarısızsa nedeni düzelt.
- Baseline'ı büyütme. `node scripts/checkLintBaseline.mjs --rebase` yalnızca yeni bir kural eklenirken, kullanıcı onayıyla ve ayrı bir commit'te çalışır.
- İhlal düzelttiysen `npm run lint:ratchet` çalıştır ve küçülen baseline'ı aynı commit'e ekle.
- Yeni kod için: dosya ≤ 250, fonksiyon ≤ 80 satır, complexity ≤ 15, parametre ≤ 4, derinlik ≤ 3, satır ≤ 120 karakter.
- Arayüz metnini `src/i18n` altına yaz; `tr ? … : …` kullanma. Stilleri `StyleSheet.create` içine yaz.
- Domain'de `Date.now()`, `new Date()` ve `Math.random()` kullanma; dışarıdan parametre al.
- Bir feature'dan başka bir feature'ı import etme; ortak parçayı `src/components` altına taşı.
- `UserData`'ya alan eklerken: `PROGRESS_FIELD_STRATEGY`, normalizasyon, gerekiyorsa `profileTransition` / `lastWriteWins`, ve normalizasyon + merge testi.
- Commit: `type(scope): özet`, en fazla 72 karakter, İngilizce, tek konu. 400 satırı aşacaksa böl.
- Log, ekran görüntüsü ve build çıktılarını köke yazma; `.audit/runs/` ya da scratchpad kullan.
- İzci kuralı: dokunduğun dosyada işinle ilgili en az bir baseline ihlalini temizle.
- `docs/quality/decisions.md` ile çelişen bir değişiklik yapmadan önce kullanıcıya sor.
