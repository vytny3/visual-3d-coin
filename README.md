# Xu 3D: tách riêng để chỉnh

Đây là đồng xu rơi vào hũ tiền 3D, tách khỏi repo `visual-3d`. Repo gồm phần dựng hình, chất liệu, vật lý rơi và tiếng leng keng, kèm một trang chỉnh thông số trực tiếp.

Toàn bộ xu được dựng bằng code three.js, không dùng file model. Muốn đổi dáng xu thì đổi thông số hoặc sửa code trong `src/coin/`.

```sh
npm install
npm run dev        # mở http://localhost:5173
```

## Trang chỉnh

- Có 2 chế độ:
  - **Thả xu**: xu rơi qua một khe ảo 9 × 48 mm (giống nắp hũ) xuống khay.
  - **Xem 1 xu**: xem cận cảnh, xu tự xoay để thấy cả 2 mặt.
- Bảng thông số bên phải gồm các nhóm: hình dáng, mặt xu, chất liệu và màu, vật lý rơi, tiếng.
  - Thông số được lưu trong trình duyệt và giữ nguyên khi tải lại trang.
- **Nạp mẫu xu** có 2 mẫu đang dùng trong app:
  - Đồng thau: xu mặc định khi bỏ tiền vào hũ.
  - Chuỗi góp: mặt trơn có chữ Z, nhiều sắc cam.
- Nhóm **Xuất · nạp**:
  - `Copy JSON`: chép thông số để dán vào app.
  - `Tải / Nạp coin-config.json`: lưu và chia sẻ thông số.
  - `Tải coin.glb`: xuất 1 xu ra file model cho engine khác.
- Phím `Space` thả 1 xu.
- Âm thanh chỉ phát sau lần đầu bạn bấm vào trang (trình duyệt chặn tự phát).
- Tham số URL để chụp ảnh hoặc so sánh nhanh:
  - `?drop=40`: thả sẵn 40 xu.
  - `?view=close`: mở chế độ xem 1 xu.
  - `?preset=1`: nạp mẫu Chuỗi góp.
  - `&still`: xu đứng yên, không tự xoay.
  - `&back`: xem mặt sau.

## Cấu trúc

| File | Nội dung |
| --- | --- |
| `src/coin/config.ts` | Kiểu dữ liệu, giá trị mặc định, 2 mẫu xu, lưu trữ. Tên trường giống hệt `MoneyCfg` trong app. |
| `src/coin/geometry.ts` | `coinGeometry()`: dựng xu bằng cách tiện tròn: mặt lõm, vành nổi, mép bo, cạnh đứng. Có 2 nhóm vật liệu: mặt và cạnh. |
| `src/coin/textures.ts` | Vẽ texture bằng canvas: mặt xu (`paintCoin`: ký hiệu hoặc chữ Z, chấm, bump) và cạnh (`paintCoinEdge`: khía). |
| `src/coin/material.ts` | `CoinMaterials` (vật liệu mặt và cạnh), `pickCoinColor()` (chọn màu theo trọng số). |
| `src/coin/physics.ts` | `CoinWorld`: cannon-es + InstancedMesh, thả qua khe, lật khi ra khe, cản khi nằm trong đống. |
| `src/coin/fastCylinder.ts` | Hình trụ va chạm, nhanh gấp ~3,7 lần `CANNON.Cylinder`, kết quả va chạm như cũ. |
| `src/coin/sound.ts` | `Clinker`: tiếng leng keng tổng hợp bằng WebAudio, không cần file âm thanh. |
| `src/main.ts` | Trang chỉnh: cảnh, đèn, camera, bảng lil-gui, xuất GLB. |
| `assets/coin-z.svg` | Chữ Z lấy từ logo Zalopay, dùng làm dấu nổi giữa mặt xu. |
| `assets/coin.spline` | File Spline gốc lúc chốt dáng xu (11/2026), chỉ để tham khảo. |

## Đơn vị và trục

- Đơn vị là **mét**, riêng thông số trong config tính bằng **mm** và **gram**.
- Tâm xu đặt ở gốc toạ độ, trục xu là **+Y**. Xu nằm phẳng thì mặt hướng lên trên.
  - `CANNON.Cylinder` của cannon-es cũng dọc trục Y nên không phải xoay bù.
- Màu của mỗi xu là `instanceColor` nhân với texture trắng. Vì vậy chỉ cần 1 texture cho mọi màu xu.
- Thông số chính của xu mặc định:
  - Kích thước: đường kính 30 mm, dày 3,6 mm, nặng 4,5 g.
  - Khe nắp hũ rộng 9 mm, nên xu phải dày **tối đa 8 mm** mới lọt.

## Đưa thay đổi về app hũ (`visual-3d`)

- **Chỉ đổi thông số**: bấm `Copy JSON`, rồi dán vào `DEFAULT_MONEY` trong `src/SavingsJar/money.ts` của app.
  - Phần `coin` vào `coin`, phần `coinPhys` vào `coinPhys`, phần `sound` vào `sound`.
  - Nếu xu thuộc một concept riêng, dán vào `CONCEPTS.<id>.coin` trong `concepts.ts`.
  - Tên trường đã khớp sẵn, không cần đổi.
  - Sau đó tăng `v` trong `MoneyCfg` và thêm một dòng vào `mergeMoney`, để máy đã lưu thông số cũ nhận được giá trị mới. Trong file đã có ví dụ cho v6 và v7.
- **Đổi code** (hình dáng, cách vẽ texture): chép hàm tương ứng sang `money.ts`.
  - Có một chỗ khác app, xem mục dưới.

### Khác app ở đâu

- **Chữ trên mặt xu đọc xuôi ở cả 2 mặt.**
  - Trong app, mặt trên hiện chữ bị lật như soi gương. Chữ Z không bị lỗi này vì `paintMark` lật bù riêng cho nó, nhưng ký hiệu ₫ thì có.
  - Ở đây đã sửa UV trong `coinGeometry` và bỏ phần lật bù trong `paintMark`.
  - Khi chép sang app, phải chép **cả hai** chỗ này cùng lúc. Chép một chỗ thì chữ Z sẽ bị ngược.
- **Trọng lực.** App chạy thế giới vật lý ở g = 3 để tờ tiền lượn chậm, rồi cộng thêm lực để xu rơi đúng `coinPhys.gravity`. Ở đây không có tờ tiền nên thế giới chạy thẳng `coinPhys.gravity`. Cảm giác rơi giống nhau.
- **Thời điểm lật khi ra khe.** Trong app, xu lật lúc ra khỏi đáy khe thật. Ở đây xu lật khi xuống tới độ cao `SLOT_Y` = 0,17 m trong `physics.ts`.
- **Đèn key.** Trang này bật đèn key có đổ bóng để thấy rõ đống xu. App mặc định tắt đèn này, nên xu trên app sẽ dịu hơn một chút.

## `coin.glb`

- Nút `Tải coin.glb` xuất 1 xu: hình dáng đầy đủ, 2 vật liệu (`CoinFace`, `CoinEdge`) và texture màu, với màu đầu tiên trong bảng màu.
- File GLB **không giữ bump**, vì glTF không có loại map này. Ký hiệu và khía vẫn hiện bằng màu nhưng không còn nổi khối.
- Khi khía cạnh chạy liền (`reedSegments = 0`), texture cạnh phải lặp `reeding` lần quanh xu.
  - Engine đích cần đọc được `KHR_texture_transform`, nếu không thì phải tự đặt lặp texture.
  - Khía chia đoạn (mặc định, 6 đoạn) thì không bị vấn đề này.
