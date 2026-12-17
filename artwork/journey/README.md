# Bến Vườn · nền bản đồ
Nền 3D minh họa chợ nổi miền Tây được tạo riêng từ mockup người dùng, không chứa chữ, nút, đường dẫn hay điểm mê cung. `src/journey.ts` và `src/journey.css` đặt các yếu tố tương tác lên lớp riêng.

Giữ khoảng trống giữa lòng sông để bố trí các bến. Khi xuất lại từ tranh gốc, dùng WebP rộng khoảng 880 px:

```sh
ffmpeg -i ben-vuon-source.png -vf scale=880:-2:flags=lanczos -c:v libwebp -quality 84 -compression_level 6 public/assets/ui/journey-river-map.webp
```
