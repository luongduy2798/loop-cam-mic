# Loop Cam & Mic

Tiện ích cho Chrome 116 trở lên, không cần build. Khi được bật, tiện ích trả track hình và tiếng từ video chạy lặp cho `getUserMedia()` trên tab hiện tại.

## Cài và dùng

1. Mở `chrome://extensions`, bật **Chế độ dành cho nhà phát triển**, bấm **Tải tiện ích đã giải nén**, chọn thư mục dự án.
2. Mở website đích và bấm biểu tượng **Loop Cam & Mic** để mở Side Panel. Nếu panel ở bên trái, chọn **Phải** trong **Cài đặt Chrome → Giao diện → Bảng điều khiển bên**.
3. Thêm URL video trực tiếp (`.mp4` hoặc `.webm`). Chọn video trong thư viện và bấm **Xem trước**. Bật tiếng bằng nút loa trên khung video.
4. Chọn nguồn **Camera** và **Micro**, bấm **Áp dụng** trước khi website mở cam/mic. Hai lựa chọn cùng clip dùng chung một nguồn phát. **Thiết bị thật** giữ nguyên thiết bị tương ứng.
5. Panel theo tab đang mở. Khi thấy **Chưa kết nối**, bấm lại biểu tượng **Loop Cam & Mic** trên tab đích để cấp quyền. Sau khi tải lại trang, bấm **Áp dụng** lại.
6. Sau khi đổi nguồn hoặc bấm **Tắt**, mở lại cam/mic trên website. Muốn dừng luồng đang dùng sau khi xóa video khỏi thư viện, bấm **Tắt**.

Dùng link công khai, không kèm token. Preview và trang đích tải video riêng; máy chủ phải cho phép CORS từ cả hai, và CSP của trang đích phải cho phép nguồn video. Micro cần clip có track âm thanh. Link YouTube không phải URL video trực tiếp.

## Kiểm tra tại máy

Thêm [video MP4 mẫu của MDN](https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4) vào thư viện. Video có cả hình lẫn tiếng và máy chủ cho phép CORS.

Chạy `python3 -m http.server 8765 --bind 127.0.0.1` từ thư mục dự án. Mở `http://127.0.0.1:8765/demo.html`, áp dụng cả cam và mic ảo rồi bấm **Nhận camera và micro**. So hình, bật tiếng, đợi video lặp một vòng. Từ chối nếu Chrome hỏi quyền dùng thiết bị thật.

Bản này chỉ thay `getUserMedia()` ở khung chính, không đăng ký thiết bị ảo với hệ điều hành hay `enumerateDevices()`. Website gọi API từ iframe, giữ tham chiếu API cũ hoặc yêu cầu cấu hình thiết bị cụ thể có thể không tương thích. Nguồn phát được giữ trong tab đến khi tắt, đổi nguồn hoặc rời trang.
