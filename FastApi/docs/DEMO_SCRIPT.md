# 🎬 Kịch bản Demo - AI Avatar Tư vấn Hành chính Công

## Thông tin chung

- **Tên dự án**: Tomo - Trợ lý ảo hành chính công
- **Thời lượng demo**: 5-7 phút
- **Đối tượng**: Cán bộ UBND, lãnh đạo, đối tác
- **Thiết bị cần có**: Máy tính có webcam, micro, loa

---

## 🎯 Mục tiêu demo

1. Giới thiệu khả năng **nhận diện khuôn mặt** và tự động chào
2. Demo **tương tác bằng giọng nói** real-time
3. Thể hiện khả năng **tư vấn đa thủ tục** hành chính
4. Demo **đa ngôn ngữ** (Tiếng Việt, Tiếng Anh)
5. Demo khả năng **ngắt lời** (interrupt) AI

---

## 📋 Chuẩn bị trước demo

### Checklist kỹ thuật

- [ ] Backend đang chạy (`uv run uvicorn main:app --port 8000`)
- [ ] Frontend đang chạy (`pnpm dev`)
- [ ] Webcam hoạt động, chất lượng tốt
- [ ] Micro hoạt động, không có tiếng ồn
- [ ] Loa/speaker hoạt động
- [ ] Kết nối mạng ổn định
- [ ] Đã test thử 1-2 câu hỏi

### Môi trường demo

- Ánh sáng đủ (để face detection hoạt động tốt)
- Không gian yên tĩnh
- Màn hình hiển thị đủ lớn cho audience

---

## 🎭 Kịch bản Demo Chi tiết

### Phần 1: Giới thiệu (30 giây)

**MC nói:**

> "Xin chào quý vị. Hôm nay tôi sẽ demo hệ thống Trợ lý ảo Tomo - AI Avatar có thể tư vấn các thủ tục hành chính công cho người dân."

---

### Phần 2: Face Detection & Greeting (1 phút)

**Hành động:**

1. Mở trình duyệt, vào trang Avatar AI
2. Đứng/ngồi trước camera
3. Đợi avatar nhận diện và chào

**Kỳ vọng:**

- 🟢 Avatar nhận diện khuôn mặt (hiện "Tracking" ở góc)
- 🟢 Avatar tự động phát video chào
- 🟢 Trạng thái chuyển sang LISTENING

**MC giải thích:**

> "Như quý vị thấy, hệ thống đã nhận diện khuôn mặt và tự động chào. Không cần nhấn nút gì cả."

---

### Phần 3: Scenario 1 - Căn cước công dân (2 phút)

**Câu hỏi người dùng (nói bằng giọng):**

> "Tôi muốn làm căn cước công dân gắn chip thì cần chuẩn bị những gì?"

**Kỳ vọng từ AI Tomo:**

- Trạng thái: LISTENING → THINKING → SPEAKING
- Trả lời về hồ sơ cần thiết:
  - Tờ khai cấp CCCD (mẫu CC01)
  - Sổ hộ khẩu hoặc xác nhận thường trú
  - Giấy khai sinh (nếu cần)
- Thông tin lệ phí: Miễn phí (lần đầu), 50.000đ (cấp lại)
- Thời gian: 7 ngày làm việc

**Câu hỏi follow-up:**

> "Vậy làm ở đâu nhanh nhất?"

**Kỳ vọng:**

- AI nhớ context (đang hỏi về CCCD)
- Trả lời: Công an cấp huyện nơi thường trú (7 ngày), tạm trú (15 ngày)

---

### Phần 4: Scenario 2 - Đăng ký kết hôn (1.5 phút)

**Câu hỏi người dùng:**

> "Tôi muốn đăng ký kết hôn. Điều kiện là gì?"

**Kỳ vọng từ AI Tomo:**

- Nam từ 20 tuổi, nữ từ 18 tuổi
- Tự nguyện, không bị ép buộc
- Không thuộc các trường hợp cấm kết hôn
- Hồ sơ cần: Tờ khai, CCCD, giấy xác nhận tình trạng hôn nhân

**Câu hỏi follow-up:**

> "Người nước ngoài kết hôn với người Việt thì làm ở đâu?"

**Kỳ vọng:**

- Trả lời: UBND cấp huyện nơi công dân Việt Nam cư trú

---

### Phần 5: Demo Interrupt - Ngắt lời AI (1 phút)

**Hành động:**

1. Hỏi một câu dài: "Cho tôi biết chi tiết quy trình làm căn cước công dân từ A đến Z"
2. Khi AI đang nói (SPEAKING), ngay lập tức nói chen vào: "Dừng lại, tôi hỏi cái khác"

**Kỳ vọng:**

- 🟢 AI dừng phát audio ngay lập tức
- 🟢 Trạng thái chuyển về LISTENING
- 🟢 AI sẵn sàng nghe câu hỏi mới

**MC giải thích:**

> "Đây là tính năng ngắt lời. Giống như nói chuyện với người thật, người dân có thể ngắt ngang bất cứ lúc nào."

---

### Phần 6: Demo Đa ngôn ngữ (1 phút)

**Hành động:**

1. Chọn ngôn ngữ "EN" từ dropdown
2. Hỏi bằng tiếng Anh: "How do I register for a marriage certificate?"

**Kỳ vọng:**

- 🟢 AI hiểu và trả lời bằng tiếng Anh
- 🟢 Nội dung chính xác như bản tiếng Việt

**MC giải thích:**

> "Hệ thống hỗ trợ 6 ngôn ngữ: Việt, Anh, Trung, Nhật, Hàn, Bồ Đào Nha - phục vụ du khách và kiều bào."

---

### Phần 7: Demo Face Lost (30 giây)

**Hành động:**

1. Che camera hoặc bước ra khỏi khung hình
2. Đợi 2 giây

**Kỳ vọng:**

- 🟢 Hiển thị "No face" ở góc camera
- 🟢 Mic tự động tắt
- 🟢 Avatar chuyển về IDLE

**MC giải thích:**

> "Khi người dân rời đi, hệ thống tự động dừng và reset, bảo mật thông tin."

---

### Phần 8: Kết thúc & Q&A (1 phút)

**MC nói:**

> "Đó là demo hệ thống Tomo. Hệ thống hiện hỗ trợ 15 thủ tục hành chính phổ biến nhất và có thể mở rộng. Quý vị có câu hỏi nào không?"

---

## 📊 Bảng tóm tắt các câu hỏi demo

| #   | Câu hỏi mẫu                | Thủ tục          | Ngôn ngữ |
| --- | -------------------------- | ---------------- | -------- |
| 1   | Làm CCCD cần gì?           | Cấp CCCD         | VI       |
| 2   | Làm ở đâu nhanh nhất?      | Cấp CCCD         | VI       |
| 3   | Điều kiện đăng ký kết hôn? | Kết hôn          | VI       |
| 4   | Người nước ngoài kết hôn?  | Kết hôn          | VI       |
| 5   | Chi tiết quy trình CCCD?   | (Demo interrupt) | VI       |
| 6   | Marriage registration?     | Kết hôn          | EN       |

---

## 🚨 Xử lý sự cố

| Vấn đề                  | Giải pháp                                                              |
| ----------------------- | ---------------------------------------------------------------------- |
| Không nhận diện face    | Kiểm tra ánh sáng, đảm bảo camera không bị che                         |
| Mic không hoạt động     | Kiểm tra permission browser, refresh trang                             |
| AI không phản hồi       | Kiểm tra backend, network, refresh trang                               |
| Audio không phát        | Kiểm tra loa, tăng volume, thử click vào trang (browser chặn autoplay) |
| Trả lời không chính xác | Chuyển sang câu hỏi khác, note lại để cải thiện                        |

---

## 📝 Câu hỏi backup (nếu cần thêm)

1. "Đăng ký khai sinh cho con cần những giấy tờ gì?"
2. "Thời hạn sử dụng CCCD là bao lâu?"
3. "Cấp lại CCCD bị mất tốn bao nhiêu tiền?"
4. "Đăng ký tạm trú cần giấy tờ gì?"
5. "Con sinh ở nước ngoài có đăng ký khai sinh trong nước được không?"

---

## ✅ Checklist sau demo

- [ ] Lưu video recording (nếu có)
- [ ] Thu thập feedback từ audience
- [ ] Note các câu hỏi AI trả lời chưa tốt
- [ ] Note các ý kiến cải tiến
- [ ] Tắt server nếu không demo tiếp

---

_Cập nhật: 2026-01-23_



Show phát hiện khuôn mặt video chào


Tôi muốn làm căn cước công dân gắn chip thì cần chuẩn bị những gì?

Vậy làm ở đâu nhanh nhất?

Tôi muốn đăng ký kết hôn. Điều kiện là gì?

Người nước ngoài kết hôn với người Việt thì làm ở đâu?

Tôi muốn làm căn cước công dân gắn chip


Show face lost tắt mic