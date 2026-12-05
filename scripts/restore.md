# Khôi phục backup Supabase

Backup từ job `scheduled_backup` trong [.gitlab-ci.yml](../.gitlab-ci.yml) là PostgreSQL custom dump đã mã hóa age, có retention 30 ngày.

## Bảo vệ khóa

- Private age identity chỉ lưu offline/password manager; không đưa vào GitLab/Forgejo, repository hoặc artifact.
- GitLab CI/CD Variable (Masked) `BACKUP_AGE_PUBLIC_KEY` chỉ chứa public recipient `age1...`.
- `SUPABASE_DB_URL` có password database; không chia sẻ hoặc in ra log.
- Chỉ thử restore trên một database rỗng, tạm thời và không chứa dữ liệu quan trọng.

## Khôi phục thử trên Windows

1. Cài `age` và PostgreSQL client có `pg_restore`.
2. Tải artifact `supabase-backup-*` từ tab **Actions** về máy tin cậy.
3. Dùng private age identity tương ứng với public recipient đã cấu hình.
4. Chạy tại repository root, thay các giá trị ví dụ bằng đường dẫn và URL database dùng một lần:

   ```powershell
   .\scripts\verify-restore.ps1 `
     -BackupFile .\pixtel-2026-01-01T02-23-00Z.dump.age `
     -AgeIdentityFile C:\secure\age-identity.txt `
     -DatabaseUrl "postgresql://USER:PASSWORD@HOST:5432/postgres?sslmode=require" `
     -ConfirmDisposableDatabase
   ```

5. Script giải mã ra file tạm, kiểm tra archive với `pg_restore --list`, restore vào database đích và xóa file tạm. Nếu bất kỳ lệnh nào thất bại, script dừng và báo lỗi.
6. Kiểm tra số lượng Auth users, profiles, player saves; xác nhận policy RLS và thực hiện đăng nhập/cloud-save bằng tài khoản thử nghiệm.

Không bỏ `-ConfirmDisposableDatabase` và không sửa script để trỏ nhầm vào production. Restore giữa hai project Supabase có thể cần xử lý riêng cho schema/extension do Supabase quản lý; nếu gặp xung đột, dừng lại và thử trên project mới dành riêng cho recovery. Không chạy restore destructive trên project đang hoạt động.

## Khôi phục production

Khi cần khôi phục thật, tạo project Supabase đích, áp dụng migrations trước, chọn thời điểm bảo trì, xác minh backup và khóa age, rồi thực hiện theo quy trình restore tương ứng với project/phiên bản Supabase. Đối chiếu Auth, profiles và saves bằng tài khoản thử nghiệm trước khi chuyển frontend/server sang project đích. Giữ project nguồn nguyên vẹn cho tới khi nghiệm thu xong.
