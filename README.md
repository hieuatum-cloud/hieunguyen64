# Song Giới

Game online cho 2 người. Mỗi người là một vị thần, tự xây một thế giới và tạo ra sinh vật.
Sau đó hai thế giới va vào nhau, và các sinh vật phải đánh nhau tới khi chỉ còn một bên.

Thắng thua dựa trên luật tự nhiên, không có "lực chiến" và không có may rủi.
Trong game, mở **Luật tự nhiên** để xem đầy đủ.

## Đưa lên mạng (miễn phí)

Bạn cần 3 tài khoản miễn phí: GitHub, Supabase và Vercel. Gói miễn phí của Vercel chỉ dành cho mục đích cá nhân, phi thương mại.

### Bước 1: Đưa mã nguồn lên GitHub

Tạo một repository mới trên GitHub rồi đưa toàn bộ thư mục này lên. Không cần đưa `node_modules` và `dist`.

### Bước 2: Tạo máy chủ trên Supabase

1. Vào supabase.com, tạo một project mới. Chọn khu vực gần bạn, ví dụ Singapore.
2. Mở **SQL Editor**, dán toàn bộ nội dung tệp `supabase/schema.sql` vào rồi bấm **Run**.
3. Bấm nút **Connect** ở đầu trang (hoặc vào **Settings > API Keys**) và sao chép 2 giá trị:
   - **Project URL**, có dạng `https://xxxx.supabase.co`
   - **Publishable key** (`sb_publishable_...`), hoặc **anon key** ở các project cũ

Không dùng **secret key** hay **service_role key**. Hai khóa đó phải được giữ kín.

### Bước 3: Đưa lên Vercel

1. Vào vercel.com, chọn **Add New > Project**, rồi chọn repository ở bước 1. Vercel tự nhận ra đây là dự án Vite.
2. Trong phần **Environment Variables**, thêm:

   | Tên | Giá trị |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_ANON_KEY` | Publishable key hoặc anon key |

3. Bấm **Deploy**. Xong thì gửi link cho bạn của mình và chơi.

Nếu thêm hoặc sửa hai biến này sau khi đã deploy, phải bấm **Redeploy** thì mới có tác dụng.

## Khi gặp trục trặc

| Hiện tượng | Cách xử lý |
|---|---|
| Trang chủ ghi "Bản thử trên một máy" | Vercel chưa có 2 biến ở bước 3. Thêm vào rồi Redeploy. |
| Báo "Supabase chưa có các hàm của game" | Chưa chạy `supabase/schema.sql`. Làm lại mục 2 của bước 2. |
| Báo "Supabase từ chối khóa" | Dán nhầm khóa. Sao chép lại rồi Redeploy. |
| Trước chơi được, giờ không kết nối được | Project Supabase miễn phí bị tạm dừng khi khoảng một tuần ít hoạt động. Vào Supabase bấm khôi phục. |
| Báo "Hai máy đang chạy hai phiên bản khác nhau" | Tải lại trang trên cả hai máy. |

## Chạy trên máy của bạn

Cần Node.js 22 trở lên.

```bash
npm install
```

```bash
npm run dev
```

Chưa có Supabase vẫn thử được: mở trang trong 2 cửa sổ của **cùng một trình duyệt**, đặt cạnh nhau để cả hai cùng hiện. Muốn nối Supabase, chép `.env.example` thành `.env` rồi điền 2 giá trị.

## Dành cho người sửa code

| Thư mục | Nội dung |
|---|---|
| `src/game` | Thẻ (`cards.ts`), bộ phận (`parts.ts`), đột biến (`mutations.ts`), địa hình, quy trình 12 thời kỳ |
| `src/sim` | Trận chiến (`battle.ts`), bảng xuyên giáp (`rules.ts`), lời giải thích (`story.ts`) |
| `src/net` | Kết nối phòng chơi, tạm dừng, lưu ván |
| `src/gfx` | Vẽ pixel art bằng mã, không có tệp ảnh |
| `src/ui` | Các màn hình |
| `supabase/schema.sql` | Bảng dữ liệu và các hàm trên máy chủ |

- `npm test`: kiểm tra luật chơi và phòng chơi.
- `npm run balance -- 400`: máy tự đánh 400 trận rồi in tỉ lệ thắng của từng thẻ, bộ phận, đột biến.
- `npm run story -- 7`: in diễn biến một trận ra màn hình.

Hai máy tự tính trận đấu riêng và phải ra kết quả y hệt nhau. Vì vậy trong `src/sim` không dùng `Math.random`, `sin`, `cos`, `pow`. Mỗi khi đổi luật hoặc chỉ số, hãy tăng `RULES` trong `src/config.ts`.
