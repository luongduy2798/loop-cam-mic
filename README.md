# Loop Cam & Mic

Tiện ích cho Chrome 116 trở lên. Phát lặp hình và tiếng từ video thành **Loop Camera** và **Loop Microphone** trên tab đang dùng. Có thể dùng khi máy chưa kết nối webcam hoặc micro.

## Cài và dùng

1. Mở `chrome://extensions`, bật **Chế độ dành cho nhà phát triển**, bấm **Tải tiện ích đã giải nén** và chọn thư mục dự án. Nếu đã cài bản cũ, bấm **Tải lại** trên thẻ tiện ích rồi tải lại trang web.
2. Trên tab website, bấm biểu tượng **Loop Cam & Mic**. Lần cài mới đã chọn sẵn một clip cho cả camera và micro. Để dùng clip khác, thêm URL MP4 hoặc WebM rồi chọn clip ở mục **Camera** và **Micro**. Nút **Xem trước** cho phép xem và nghe thử.
3. Bấm **Áp dụng**, sau đó bật cam/mic trên website. Nếu website có danh sách thiết bị, chọn **Loop Camera** và **Loop Microphone**. Khi cả hai nguồn lấy từ clip, trang có thể mở chúng mà chưa từng được cấp quyền phần cứng.
4. Để đổi nguồn, chọn lại, bấm **Áp dụng** rồi mở lại cam/mic trên website. **Thiết bị thật** dùng quyền thông thường của Chrome. Bấm **Tắt** để gỡ các nguồn Loop khỏi tab. Sau khi tải lại trang, bấm **Áp dụng** lại.

Khi bảng điều khiển báo **Chưa kết nối**, bấm lại biểu tượng tiện ích trên tab HTTPS hoặc localhost. Với clip từ URL, dùng đường dẫn video trực tiếp công khai, không kèm token. Máy chủ cần cho phép CORS, trang cần cho phép tải nguồn video và clip dùng làm micro cần có tiếng.

## Phạm vi

Nguồn Loop xuất hiện qua `enumerateDevices()` và `getUserMedia()` trong khung chính của tab. Website dùng iframe hoặc giữ bản API cũ có thể chưa nhận nguồn Loop.

Moodlab kiểm tra quyền Camera và Microphone của Chrome khi mở màn hình **Go LIVE**. Nếu báo thiếu quyền, bấm **Website báo thiếu quyền? Mở cài đặt trang** trong tiện ích. Quyền **Cho phép** ở đây cũng cho website dùng thiết bị thật khi tắt tiện ích. Sau khi đổi quyền, quay lại Moodlab, tải lại trang, bấm **Áp dụng** trước khi mở **Go LIVE**.

Để kiểm tra thủ công, mở `demo.html` qua HTTPS hoặc localhost, áp dụng cả hai nguồn rồi bấm **Nhận camera và micro**. Trang kiểm tra sẽ chọn thiết bị theo tên và đối chiếu ID của từng track.
