# Project memory

## Product intent & audience

- Dernek/kulüp yönetim paneli (Vite + React, Node.js backend starter).
- Temel işlevler: üye yönetimi, Talepler/Faaliyetler, Gelir/Gider Girişi ile ödeme kaydı, Üye Kütüğü.
- Gelir/gider kayıtlarında ödeme türleri: "Sosyal Yardım" ve "Eğitim Destek Ödemesi".
- Hedef kitle: yöneticiler; yardım alan kişilerin ve üye durumlarının takibini yapıyorlar.

## Brand personality & voice

- Türkçe arayüz ve Türkçe menü/tanımlamalar.

## Visual design & UX direction

- Tailwind CSS + lucide-react ikonları (proje standardı; ek UI paketinden kaçınılıyor).
- Admin menüsünde "Sosyal Yardım" sayfası "Talepler/Faaliyetler" altında.
- Liste sayfası deseni: üstte özet kartları, arama/filtreler, tür etiketleri ("Sosyal"/"Eğitim"), toplam ve son ödeme tarihi.
- Detay görünümü: isme tıklayınca ay bazlı döküm; her ayın toplamı ve altında ödeme satırları (tarih, tür, tutar).
- Yeniden kullanılabilir sıralama/filtre bileşenleri ayrı dosyada; birden çok listede kullanılıyor:
  - Sıralama: başlığa tıklayarak artan/azalan, aktif sütunda yön oku.
  - Filtre: başlıkta huni ikonu (aktifken turuncu). Ad/üye için isim arama, tutar sütunları için min–max (negatif değerler kabul edilir, ör. fazla ödeme tespiti), sayı sütunları için min–max adet, tarih aralığı filtreleri.
  - Liste üstünde kalan kayıt sayısı ("12 / 40 kişi") ve aktif filtrede "Filtreleri temizle" butonu.
- Sosyal Yardım ve Üye Kütüğü listeleri bu desene geçirildi; yeni listelerde de kullanılması bekleniyor.

## Decisions, constraints & rationale

- Yardım alan kişi tespiti: ödeme üyeye bağlıysa üye adı, aksi halde açıklama (description) metninden isim çıkarılıyor — çoğu ödeme üyeye bağlı değil.
- Yeni veri modeli yerine mevcut ödeme kayıtlarından türetme tercih edildi (ekstra veri girişi yok).
- `person_identity` alanı mevcut; üye bağlantısı için kullanılıyor.
- Tüm filtreleme/sıralama istemci tarafında türetilmiş veri üzerinde yapılıyor.

## Open questions & assumptions

- Açıklamadan çıkarılan isimlerde yazım farklılıkları aynı kişiyi iki kez gösterebilir — isim normalizasyonu/manuel birleştirme gerekli mi?
- Hassas veriler (kimlik bilgileri, token'lar vb.) asla hafızaya/repoya yazılmaz; güvenli saklama kapsamı netleştirilmeli.
- Ay bazlı dökümde yıl geçişleri ve boş ayların gösterimi nasıl olmalı?