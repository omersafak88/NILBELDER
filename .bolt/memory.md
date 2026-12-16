# Project memory

## Product intent & audience

- Dernek/kulüp yönetim paneli (Vite + React, Node.js backend starter).
- Temel işlevler: üye yönetimi, Talepler/Faaliyetler, Gelir/Gider Girişi ile ödeme kaydı.
- Gelir/gider kayıtlarında ödeme türleri: "Sosyal Yardım" ve "Eğitim Destek Ödemesi".
- Hedef kitle: yöneticiler; yardım alan kişilerin takibini yapıyorlar.

## Brand personality & voice

- Türkçe arayüz ve Türkçe menü/tanımlamalar.

## Visual design & UX direction

- Tailwind CSS + lucide-react ikonları (proje standardı; ek UI paketinden kaçınılıyor).
- Admin menüsünde "Sosyal Yardım" sayfası "Talepler/Faaliyetler" altında.
- Liste sayfası deseni: üstte özet kartları (kaç kişi yardım aldı, tür bazında toplam tutar), arama ve tür filtresi, isim başına tür etiketi ("Sosyal"/"Eğitim"), toplam ve son ödeme tarihi.
- Detay görünümü: isme tıklayınca ay bazlı döküm; her ayın toplamı ve altında ödeme satırları (tarih, tür, tutar).
- Liste tablo başlıkları sütun bazlı sıralama + filtreleme içerir:
  - Sıralama: başlığa tıklayarak artan/azalan, aktif sütunda yön oku.
  - Filtre: başlıkta huni ikonu (aktifken turuncu). Ad Soyad: isim arama + yalnız üye/üye değil seçimi; Tür: sosyal/eğitim/ikisi; tutar sütunlarında min–max; Son Yardım: tarih aralığı.
  - Liste üstünde kalan kişi sayısı ("12 / 40 kişi") ve aktif filtreyken "Filtreleri temizle" butonu.
  - Yeniden kullanılabilir başlık/filtre bileşenleri ayrı dosyada; başka listelere de taşınabilir.

## Decisions, constraints & rationale

- Yardım alan kişi tespiti: ödeme üyeye bağlıysa üye adı, aksi halde açıklama (description) metninden isim çıkarılıyor — çoğu ödeme üyeye bağlı değil.
- Yeni veri modeli yerine mevcut ödeme kayıtlarından türetme tercih edildi (ekstra veri girişi yok).
- `person_identity` alanı mevcut; üye bağlantısı için kullanılıyor.
- Tüm filtreleme/sıralama istemci tarafında türetilmiş veri üzerinde yapılıyor.

## Open questions & assumptions

- Açıklamadan çıkarılan isimlerde yazım farklılıkları aynı kişiyi iki kez gösterebilir — isim normalizasyonu/manuel birleştirme gerekli mi?
- Ödemelerde güvenli saklama gereksinimleri varsa (kimlik bilgileri, token'lar vb. asla hafızaya/repoya yazılmamalı) kapsam netleştirilmeli.
- Ay bazlı dökümde yıl geçişleri ve boş ayların gösterimi nasıl olmalı?