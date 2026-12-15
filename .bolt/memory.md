# Project memory

## Product intent & audience

- Dernek/kulüp yönetim paneli (Vite + React, Node.js backend starter).
- Temel işlevler: üye yönetimi, Talepler/Faaliyetler, Gelir/Gider Girişi ile ödeme kaydı.
- Gelir/gider kayıtlarında ödeme türleri: "Sosyal Yardım" ve "Eğitim Destek Ödemesi".
- Hedef kitle: yöneticiler; yardım alan kişilerin takibini yapmak istiyorlar.

## Brand personality & voice

- Türkçe arayüz ve Türkçe menü/tanımlamalar.

## Visual design & UX direction

- Tailwind CSS + lucide-react ikonları (proje standardı; ek UI paketinden kaçınılıyor).
- Admin menüsünde "Sosyal Yardım" sayfası "Talepler/Faaliyetler" altında konumlandırıldı.
- Liste sayfası deseni: üstte özet kartları (kaç kişi yardım aldı, tür bazında toplam tutar), arama ve tür filtresi (yalnızca sosyal / yalnızca eğitim), isim başına tür etiketi ("Sosyal"/"Eğitim"), toplam ve son ödeme tarihi.
- Detay görünümü: isme tıklayınca ay bazlı döküm; her ayın toplamı ve altında ödeme satırları (tarih, tür, tutar).
- Mevcut Gelir/Gider verileri tekrar veri girişi olmadan kullanılıyor.

## Decisions, constraints & rationale

- Yardım alan kişi tespiti: ödeme bir üyeye bağlıysa üye adı, aksi halde açıklama (description) metninden isim çıkarılıyor — çoğu ödeme üyeye bağlı değil.
- Yeni veri modeli yerine mevcut ödeme kayıtlarından türetme tercih edildi (ekstra veri girişi yok).
- `person_identity` alanı mevcut; üye bağlantısı için kullanılıyor.

## Open questions & assumptions

- Açıklamadan çıkarılan isimlerde yazım farklılıkları aynı kişiyi iki kez gösterebilir — isim normalizasyonu/manuel birleştirme gerekli mi?
- Ödemelerde güvenli saklama gereksinimleri varsa (varsa kimlik bilgileri, token'lar vb. asla hafızaya/repoya yazılmamalı) bunların kapsamı netleştirilmeli.
- Ay bazlı dökümde yıl geçişleri ve boş ayların gösterimi nasıl olmalı?