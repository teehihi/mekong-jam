[![Mekong Jam: ghe trái cây trên chợ nổi miền Tây](artwork/mekong-jam-cover.webp)](https://teehihi.itch.io/mekong-jam)

# MEKONG JAM — Náo nhiệt chợ nổi, thử tài điều ghe!

**Nguyễn Nhật Thiên**  
VNGGames Launchpad Apprentice · Builder

[Chơi trên web](https://teehihi.itch.io/mekong-jam) · [Mã nguồn](https://github.com/teehihi/mekong-jam) · [Level Studio](https://mekong-jam-level-studio.vercel.app/)

## 1. Bạn chọn game nào, và vì sao?

Em chọn Car Match – Traffic Puzzle vì thích cách game sử dụng luật chơi đơn giản nhưng vẫn buộc người chơi phải suy nghĩ về thứ tự di chuyển. Chỉ cần chọn sai vài lượt là khay có thể đầy ngay.

Khi bắt tay vào làm, em muốn thử một bối cảnh gần gũi với Việt Nam hơn nên nghĩ đến chợ nổi miền Tây. Em thay xe bằng những chiếc ghe chở trái cây, đường đi thành luồng nước và khay chứa thành bến ghe. Từ ý tưởng đó, em đặt tên game là Mekong Jam.

## 2. Bạn làm được gì, chưa làm được gì?

Em làm **5 màn có thắng, thua và chơi lại**, cùng bản đồ hành trình, 10 thành tích, bộ sưu tập ghe và Xu Bến. Game dùng **TypeScript, Phaser 3 và Vite**. Em tách luật ra khỏi phần hiển thị để lúc bấm ghe, lúc cập nhật trạng thái mắt và lúc chạy bộ giải đều dùng chung một cách kiểm tra đường ra.

Dữ liệu màn nằm trong `levels/*.json`. Thêm `levels/06.json` hợp lệ rồi build lại là game nhận màn mới, không phải sửa TypeScript. **Level Studio** cho phép vẽ màn và xuất JSON; `npm run levels` kiểm tra cả 5 màn đều có lời giải. Em chưa làm các tuỳ chọn như hoàn tác hay xáo trộn, và chưa có đủ lượt chơi thử để biết độ khó tăng có đều không.

## 3. Màn 5 khó hơn màn 1 ở chỗ nào?

| | Màn 1 | Màn 5 |
| :--- | :---: | :---: |
| Lưới | 5 × 5 | 7 × 7 |
| Ghe / màu | 6 / 2 | 24 / 4 |
| Ghe có đường đi ngay lúc đầu | 6 | 4 |
| Chỗ ở bến | 5 | 5 |

Màn 1 cho thử ghép bộ ba với cả 6 ghe đều đi được ngay. Ở màn 5, các bãi cạn thu hẹp luồng và nhiều ghe chặn nhau. Bến vẫn chỉ có 5 chỗ, nên đôi khi phải đưa một ghe màu khác đi trước để mở đường cho màu đang cần, nhưng không được để bến đầy.

## 4. Nếu có thêm một tuần, bạn làm gì trước tiên?

Em đã gửi Mekong Jam cho vài người bạn chơi thử và nhận được phản hồi khá tích cực. Nếu có thêm một tuần, em muốn phát triển thêm các tính năng thường thấy ở game casual, như vật phẩm hỗ trợ (boosters) giúp người chơi vượt qua màn khó, hệ thống quảng cáo nhận thưởng để đổi lấy lượt hỗ trợ hoặc Xu Bến, cùng một số màn chơi mới.

Em cũng muốn thử nghiệm các tính năng này với người chơi thực tế để xem chúng có giúp game thú vị hơn không. Ban đầu Mekong Jam chỉ là một bài về nhà, nhưng em muốn tiếp tục phát triển thành một game có thể phát hành chính thức sau đợt tuyển dụng.

---

**Chạy dự án:** Node.js ≥ 22.18.0 · `npm ci && npm run dev`.

**Kiểm thử:** `npm test` · `npm run levels`.

**Ghi nhận:** Dự án cá nhân có sử dụng AI hỗ trợ lập trình, đồ họa và âm thanh. Không sao chép mã nguồn hay hình ảnh từ Car Match. Nguồn tài nguyên và giấy phép: [NOTICE.md](https://github.com/teehihi/mekong-jam/blob/main/NOTICE.md?utm_source=chatgpt.com).
