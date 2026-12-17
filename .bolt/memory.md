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
  - Filtre: başlıkta huni ikonu (aktifken turuncu). İsim arama, tutar için min–max, sayı için min–max adet, tarih aralığı filtreleri.
  - Liste üstünde kalan kayıt sayısı ("12 / 40 kişi") ve aktif filtrede "Filtreleri temizle" butonu.
- Excel dışa aktarma deseni (Üye Kütüğü, Sosyal Yardım, Gelir/Gider'de uygulandı, yeni listelerde de bekleniyor):
  - Yeşil "Excel'e Aktar" butonu, kayıt sayısının yanında; yükleme/boş sonuçta devre dışı.
  - Dosya adı tarih içerir (ör. "Uye_Kutugu_2026-12-16.xlsx"); ekrandaki filtre ve sıralamayı yansıtır; tutarlar sayısal kaydedilir.
  - Tek sayfa (Üye Kütüğü, Gelir/Gider) veya çok sayfalı (Sosyal Yardım: "Yardım Alanlar" özeti + "Ödeme Detayı") olabilir.
- Gelir/Gider listesi bu desene geçirildi; üst paneldeki tarih seçimi + "Kayıtları Getir" akışı korundu, kolon filtreleri getirilen kayıtları daraltıyor. Tablo üstü barında ekrandaki kayıtların gelir/gider/net toplamları gösteriliyor.
- Üye Durumu etiketi deseni (Aktif/Pasif): yeşil "Aktif", gri "Pasif" etiket; listede, detay görünümünde isim yanında ve Excel dışa aktarımda "Üye Durumu" kolonu olarak yer alıyor.

## Decisions, constraints & rationale

- Üye Kütüğü artık pasif üyeleri de listeliyor; pasiflik "Üye Durumu" sütunuyla belirtiliyor (listeden gizlemek yerine durum etiketi tercih edildi). Bu kolonda filtre (tümü/aktif/pasif) ve sıralama (aktifler önce) mevcut.
- Yardım alan kişi tespiti: ödeme üyeye bağlıysa üye adı, aksi halde açıklama (description) metninden isim çıkarılıyor — çoğu ödeme üyeye bağlı değil.
- Yeni veri modeli yerine mevcut ödeme kayıtlarından türetme tercih edildi (ekstra veri girişi yok).
- `person_identity` alanı mevcut; üye bağlantısı için kullanılıyor.
- Tüm filtreleme/sıralama istemci tarafında türetilmiş veri üzerinde yapılıyor; Excel dışa aktarma da aynı türetilmiş veriden üretiliyor.
- Paylaşılan Excel indirme yardımcı fonksiyonu tek yerde, listeler yeniden kullanıyor.

## Open questions & assumptions

- Açıklamadan çıkarılan isimlerde yazım farklılıkları aynı kişiyi iki kez gösterebilir — isim normalizasyonu/manuel birleştirme gerekli mi?
- Pasif üye tanımı/kriteri ve pasif üyelerin diğer listelerdeki (özet kartlar, Sosyal Yardım vb.) nasıl sayılacağı netleşmedi.
- Hassas veriler (kimlik bilgileri, token'lar vb.) asla hafızaya/repoya yazılmaz; güvenli saklama kapsamı netleştirilmeli.
- Ay bazlı dökümde yıl geçişleri ve boş ayların gösterimi nasıl olmalı?
- Excel dışa aktarımlar, yeni Gelir/Gider filtreleri ve Üye Durumu kolonu henüz gerçek ortamda ekran testi yapılmadı.