/**
 * 5 Bộ đề Thực hành CSDL & SQL (Bài 13 & Bài 14) chuẩn cấu trúc kiểm tra phòng máy 15 phút
 * Tổng điểm mỗi đề: 2,50 điểm (Câu 1: 0,75đ | Câu 2: 0,75đ | Câu 3: 1,00đ)
 */
(function (global) {
  'use strict';

  const PRACTICE_EXAMS = [
    {
      id: 'de-01',
      code: 'Đề 01',
      title: 'Quản lí dự án học tập',
      intro:
        'Nhóm học sinh Trường THPT xây dựng CSDL quan hệ quản lí dự án nghiên cứu khoa học gồm 3 bảng:',
      tablesInfo: [
        {
          name: 'NHOM',
          sig: 'NHOM(MaNhom, TenNhom, Lop, GVHD)',
          desc: 'Lưu thông tin nhóm học sinh (mỗi nhóm có mã MaNhom duy nhất).'
        },
        {
          name: 'DUAN',
          sig: 'DUAN(MaDA, TenDA, SoTuan)',
          desc: 'Lưu thông tin dự án (mỗi dự án có mã MaDA duy nhất).'
        },
        {
          name: 'TIENDO',
          sig: 'TIENDO(MaNhom, MaDA, DotBaoCao, DiemSo)',
          desc: 'Lưu điểm báo cáo theo từng nhóm, từng dự án và đợt báo cáo.'
        }
      ],
      sampleTable: {
        title: 'Bảng NHOM (dữ liệu hiện có)',
        cols: ['MaNhom', 'TenNhom', 'Lop', 'GVHD'],
        rows: [
          ['N01', 'STEM Xanh', '11A7', 'Trần Hà Giang'],
          ['N02', 'AI Học đường', '11A10', 'Nguyễn Minh Trí']
        ]
      },
      plannedTables: [
        { title: 'Cấu trúc dự kiến của bảng DUAN', cols: ['MaDA', 'TenDA', 'SoTuan'] },
        { title: 'Cấu trúc dự kiến của bảng TIENDO', cols: ['MaNhom', 'MaDA', 'DotBaoCao', 'DiemSo'] }
      ],
      q1: {
        items: [
          {
            label: 'a) Bảng NHOM (0,25 điểm)',
            options: ['MaNhom', 'TenNhom', 'Lop', 'GVHD'],
            correct: 'MaNhom',
            explain: 'MaNhom định danh duy nhất cho mỗi nhóm học sinh.'
          },
          {
            label: 'b) Bảng DUAN (0,25 điểm)',
            options: ['MaDA', 'TenDA', 'SoTuan'],
            correct: 'MaDA',
            explain: 'MaDA định danh duy nhất cho mỗi dự án.'
          },
          {
            label: 'c) Bảng TIENDO (0,25 điểm)',
            options: [
              'MaNhom',
              'MaDA',
              '(MaNhom, MaDA)',
              '(MaNhom, MaDA, DotBaoCao)',
              'DiemSo'
            ],
            correct: '(MaNhom, MaDA, DotBaoCao)',
            explain:
              'Một nhóm làm một dự án có nhiều đợt báo cáo khác nhau nên cần khóa chính tổ hợp 3 cột (MaNhom, MaDA, DotBaoCao).'
          }
        ]
      },
      q2: {
        childTable: 'TIENDO',
        aLabel: 'a) Khóa ngoại trong bảng TIENDO (0,25 điểm)',
        aOptions: [
          'MaNhom và MaDA',
          'MaNhom và DotBaoCao',
          'MaDA và DiemSo',
          'DotBaoCao và DiemSo'
        ],
        aCorrect: 'MaNhom và MaDA',
        aExplain:
          'Bảng TIENDO có 2 khóa ngoại là MaNhom (tham chiếu NHOM) và MaDA (tham chiếu DUAN).',
        childCols: ['MaNhom', 'MaDA', 'DotBaoCao', 'DiemSo'],
        refTables: ['NHOM', 'DUAN', 'TIENDO'],
        refCols: ['MaNhom', 'TenNhom', 'MaDA', 'TenDA', 'DotBaoCao', 'DiemSo'],
        expectedLinks: [
          { childCol: 'MaNhom', refTable: 'NHOM', refCol: 'MaNhom' },
          { childCol: 'MaDA', refTable: 'DUAN', refCol: 'MaDA' }
        ]
      },
      q3: {
        tableName: 'DUAN',
        cols: [
          { name: 'MaDA', type: 'VARCHAR(10)', pk: true, notNull: true },
          { name: 'TenDA', type: 'VARCHAR(50)', pk: false, notNull: true },
          { name: 'SoTuan', type: 'INT', pk: false, notNull: false }
        ],
        targetRow: { MaDA: 'DA03', TenDA: 'Vuon thong QR', SoTuan: 8 },
        decoyRow: { MaDA: 'DA01', TenDA: 'He thong tuoi tu dong', SoTuan: 6 },
        updateCol: 'SoTuan',
        updateVal: 10,
        prompts: {
          a: 'a) Tạo bảng DUAN: MaDA (VARCHAR(10), khóa chính), TenDA (VARCHAR(50), NOT NULL), SoTuan (INT) (0,25 điểm - tự gõ)',
          b: "b) Thêm dòng vào DUAN: MaDA = 'DA03', TenDA = 'Vuon thong QR', SoTuan = 8 (0,25 điểm - tự gõ)",
          c: "c) Cập nhật dữ liệu: Đổi SoTuan của dự án có MaDA = 'DA03' thành 10 (0,25 điểm - tự gõ)",
          d: "d) Xóa dữ liệu: Xóa dòng trong DUAN có MaDA = 'DA03' (0,25 điểm - tự gõ)"
        },
        solutions: {
          a: `CREATE TABLE DUAN (\n  MaDA VARCHAR(10) PRIMARY KEY,\n  TenDA VARCHAR(50) NOT NULL,\n  SoTuan INT\n);`,
          b: `INSERT INTO DUAN (MaDA, TenDA, SoTuan)\nVALUES ('DA03', 'Vuon thong QR', 8);`,
          c: `UPDATE DUAN\nSET SoTuan = 10\nWHERE MaDA = 'DA03';`,
          d: `DELETE FROM DUAN\nWHERE MaDA = 'DA03';`
        }
      }
    },

    /* ==================== ĐỀ 02 ==================== */
    {
      id: 'de-02',
      code: 'Đề 02',
      title: 'Quản lí mượn sách thư viện',
      intro:
        'Thư viện trường THPT xây dựng CSDL quan hệ quản lí bạn đọc và lượt mượn sách gồm 3 bảng:',
      tablesInfo: [
        {
          name: 'DOCGIA',
          sig: 'DOCGIA(MaDG, HoTen, Lop, SDT)',
          desc: 'Lưu thông tin độc giả học sinh (mỗi độc giả có mã MaDG duy nhất).'
        },
        {
          name: 'SACH',
          sig: 'SACH(MaSach, TenSach, SoTrang)',
          desc: 'Lưu thông tin đầu sách (mỗi cuốn sách có mã MaSach duy nhất).'
        },
        {
          name: 'MUONSACH',
          sig: 'MUONSACH(MaDG, MaSach, NgayMuon, SoLuong)',
          desc: 'Lưu thông tin mượn sách theo từng độc giả, từng đầu sách và ngày mượn.'
        }
      ],
      sampleTable: {
        title: 'Bảng DOCGIA (dữ liệu hiện có)',
        cols: ['MaDG', 'HoTen', 'Lop', 'SDT'],
        rows: [
          ['DG01', 'Lê Minh Anh', '11A2', '0912345678'],
          ['DG02', 'Phạm Quốc Huy', '11A5', '0987654321']
        ]
      },
      plannedTables: [
        { title: 'Cấu trúc dự kiến của bảng SACH', cols: ['MaSach', 'TenSach', 'SoTrang'] },
        { title: 'Cấu trúc dự kiến của bảng MUONSACH', cols: ['MaDG', 'MaSach', 'NgayMuon', 'SoLuong'] }
      ],
      q1: {
        items: [
          {
            label: 'a) Bảng DOCGIA (0,25 điểm)',
            options: ['MaDG', 'HoTen', 'Lop', 'SDT'],
            correct: 'MaDG',
            explain: 'MaDG định danh duy nhất mỗi độc giả.'
          },
          {
            label: 'b) Bảng SACH (0,25 điểm)',
            options: ['MaSach', 'TenSach', 'SoTrang'],
            correct: 'MaSach',
            explain: 'MaSach là mã duy nhất của mỗi đầu sách.'
          },
          {
            label: 'c) Bảng MUONSACH (0,25 điểm)',
            options: [
              'MaDG',
              'MaSach',
              '(MaDG, MaSach)',
              '(MaDG, MaSach, NgayMuon)',
              'SoLuong'
            ],
            correct: '(MaDG, MaSach, NgayMuon)',
            explain:
              'Một độc giả có thể mượn lại cùng một đầu sách vào các ngày khác nhau -> khóa chính tổ hợp là (MaDG, MaSach, NgayMuon).'
          }
        ]
      },
      q2: {
        childTable: 'MUONSACH',
        aLabel: 'a) Khóa ngoại trong bảng MUONSACH (0,25 điểm)',
        aOptions: [
          'MaDG và MaSach',
          'MaDG và NgayMuon',
          'MaSach và SoLuong',
          'NgayMuon và SoLuong'
        ],
        aCorrect: 'MaDG và MaSach',
        aExplain: 'MUONSACH chứa 2 khóa ngoại là MaDG (tham chiếu DOCGIA) và MaSach (tham chiếu SACH).',
        childCols: ['MaDG', 'MaSach', 'NgayMuon', 'SoLuong'],
        refTables: ['DOCGIA', 'SACH', 'MUONSACH'],
        refCols: ['MaDG', 'HoTen', 'MaSach', 'TenSach', 'NgayMuon', 'SoLuong'],
        expectedLinks: [
          { childCol: 'MaDG', refTable: 'DOCGIA', refCol: 'MaDG' },
          { childCol: 'MaSach', refTable: 'SACH', refCol: 'MaSach' }
        ]
      },
      q3: {
        tableName: 'SACH',
        cols: [
          { name: 'MaSach', type: 'VARCHAR(10)', pk: true, notNull: true },
          { name: 'TenSach', type: 'VARCHAR(60)', pk: false, notNull: true },
          { name: 'SoTrang', type: 'INT', pk: false, notNull: false }
        ],
        targetRow: { MaSach: 'S05', TenSach: 'Tin hoc 11 ICT', SoTrang: 180 },
        decoyRow: { MaSach: 'S01', TenSach: 'Giai tich 11', SoTrang: 160 },
        updateCol: 'SoTrang',
        updateVal: 200,
        prompts: {
          a: 'a) Tạo bảng SACH: MaSach (VARCHAR(10), khóa chính), TenSach (VARCHAR(60), NOT NULL), SoTrang (INT) (0,25 điểm - tự gõ)',
          b: "b) Thêm dòng vào SACH: MaSach = 'S05', TenSach = 'Tin hoc 11 ICT', SoTrang = 180 (0,25 điểm - tự gõ)",
          c: "c) Cập nhật dữ liệu: Đổi SoTrang của sách có MaSach = 'S05' thành 200 (0,25 điểm - tự gõ)",
          d: "d) Xóa dữ liệu: Xóa dòng trong SACH có MaSach = 'S05' (0,25 điểm - tự gõ)"
        },
        solutions: {
          a: `CREATE TABLE SACH (\n  MaSach VARCHAR(10) PRIMARY KEY,\n  TenSach VARCHAR(60) NOT NULL,\n  SoTrang INT\n);`,
          b: `INSERT INTO SACH (MaSach, TenSach, SoTrang)\nVALUES ('S05', 'Tin hoc 11 ICT', 180);`,
          c: `UPDATE SACH\nSET SoTrang = 200\nWHERE MaSach = 'S05';`,
          d: `DELETE FROM SACH\nWHERE MaSach = 'S05';`
        }
      }
    },

    /* ==================== ĐỀ 03 ==================== */
    {
      id: 'de-03',
      code: 'Đề 03',
      title: 'Quản lí câu lạc bộ học sinh',
      intro:
        'Đoàn trường THPT xây dựng CSDL quan hệ quản lí học sinh đăng kí sinh hoạt câu lạc bộ theo từng học kì gồm 3 bảng:',
      tablesInfo: [
        {
          name: 'HOCSINH',
          sig: 'HOCSINH(MaHS, HoTen, Lop, Email)',
          desc: 'Lưu thông tin học sinh (mỗi học sinh có mã MaHS duy nhất).'
        },
        {
          name: 'CLB',
          sig: 'CLB(MaCLB, TenCLB, SoThanhVien)',
          desc: 'Lưu danh sách các câu lạc bộ (mỗi câu lạc bộ có mã MaCLB duy nhất).'
        },
        {
          name: 'THAMGIA',
          sig: 'THAMGIA(MaHS, MaCLB, HocKi, VaiTro)',
          desc: 'Lưu quá trình tham gia câu lạc bộ theo từng học sinh, từng CLB và từng học kì.'
        }
      ],
      sampleTable: {
        title: 'Bảng HOCSINH (dữ liệu hiện có)',
        cols: ['MaHS', 'HoTen', 'Lop', 'Email'],
        rows: [
          ['HS01', 'Nguyễn Gia Bảo', '11A1', 'bao11a1@school.edu.vn'],
          ['HS02', 'Trần Khánh Linh', '11A8', 'linh11a8@school.edu.vn']
        ]
      },
      plannedTables: [
        { title: 'Cấu trúc dự kiến của bảng CLB', cols: ['MaCLB', 'TenCLB', 'SoThanhVien'] },
        { title: 'Cấu trúc dự kiến của bảng THAMGIA', cols: ['MaHS', 'MaCLB', 'HocKi', 'VaiTro'] }
      ],
      q1: {
        items: [
          {
            label: 'a) Bảng HOCSINH (0,25 điểm)',
            options: ['MaHS', 'HoTen', 'Lop', 'Email'],
            correct: 'MaHS',
            explain: 'MaHS định danh duy nhất cho mỗi học sinh.'
          },
          {
            label: 'b) Bảng CLB (0,25 điểm)',
            options: ['MaCLB', 'TenCLB', 'SoThanhVien'],
            correct: 'MaCLB',
            explain: 'MaCLB định danh duy nhất cho mỗi câu lạc bộ.'
          },
          {
            label: 'c) Bảng THAMGIA (0,25 điểm)',
            options: [
              'MaHS',
              'MaCLB',
              '(MaHS, MaCLB)',
              '(MaHS, MaCLB, HocKi)',
              'VaiTro'
            ],
            correct: '(MaHS, MaCLB, HocKi)',
            explain:
              'Học sinh có thể tham gia cùng CLB ở nhiều học kì khác nhau -> khóa chính tổ hợp (MaHS, MaCLB, HocKi).'
          }
        ]
      },
      q2: {
        childTable: 'THAMGIA',
        aLabel: 'a) Khóa ngoại trong bảng THAMGIA (0,25 điểm)',
        aOptions: [
          'MaHS và MaCLB',
          'MaHS và HocKi',
          'MaCLB và VaiTro',
          'HocKi và VaiTro'
        ],
        aCorrect: 'MaHS và MaCLB',
        aExplain: 'Bảng THAMGIA có 2 khóa ngoại là MaHS (tham chiếu HOCSINH) và MaCLB (tham chiếu CLB).',
        childCols: ['MaHS', 'MaCLB', 'HocKi', 'VaiTro'],
        refTables: ['HOCSINH', 'CLB', 'THAMGIA'],
        refCols: ['MaHS', 'HoTen', 'MaCLB', 'TenCLB', 'HocKi', 'VaiTro'],
        expectedLinks: [
          { childCol: 'MaHS', refTable: 'HOCSINH', refCol: 'MaHS' },
          { childCol: 'MaCLB', refTable: 'CLB', refCol: 'MaCLB' }
        ]
      },
      q3: {
        tableName: 'CLB',
        cols: [
          { name: 'MaCLB', type: 'VARCHAR(10)', pk: true, notNull: true },
          { name: 'TenCLB', type: 'VARCHAR(50)', pk: false, notNull: true },
          { name: 'SoThanhVien', type: 'INT', pk: false, notNull: false }
        ],
        targetRow: { MaCLB: 'CLB04', TenCLB: 'Robotics Tre', SoThanhVien: 25 },
        decoyRow: { MaCLB: 'CLB01', TenCLB: 'Tin hoc Ung dung', SoThanhVien: 30 },
        updateCol: 'SoThanhVien',
        updateVal: 32,
        prompts: {
          a: 'a) Tạo bảng CLB: MaCLB (VARCHAR(10), khóa chính), TenCLB (VARCHAR(50), NOT NULL), SoThanhVien (INT) (0,25 điểm - tự gõ)',
          b: "b) Thêm dòng vào CLB: MaCLB = 'CLB04', TenCLB = 'Robotics Tre', SoThanhVien = 25 (0,25 điểm - tự gõ)",
          c: "c) Cập nhật dữ liệu: Đổi SoThanhVien của câu lạc bộ có MaCLB = 'CLB04' thành 32 (0,25 điểm - tự gõ)",
          d: "d) Xóa dữ liệu: Xóa dòng trong CLB có MaCLB = 'CLB04' (0,25 điểm - tự gõ)"
        },
        solutions: {
          a: `CREATE TABLE CLB (\n  MaCLB VARCHAR(10) PRIMARY KEY,\n  TenCLB VARCHAR(50) NOT NULL,\n  SoThanhVien INT\n);`,
          b: `INSERT INTO CLB (MaCLB, TenCLB, SoThanhVien)\nVALUES ('CLB04', 'Robotics Tre', 25);`,
          c: `UPDATE CLB\nSET SoThanhVien = 32\nWHERE MaCLB = 'CLB04';`,
          d: `DELETE FROM CLB\nWHERE MaCLB = 'CLB04';`
        }
      }
    },

    /* ==================== ĐỀ 04 ==================== */
    {
      id: 'de-04',
      code: 'Đề 04',
      title: 'Quản lí bảo trì phòng máy tính',
      intro:
        'Tổ Tin học xây dựng CSDL quan hệ quản lí thiết bị và lịch kiểm tra bảo trì các phòng máy thực hành gồm 3 bảng:',
      tablesInfo: [
        {
          name: 'PHONGMAY',
          sig: 'PHONGMAY(MaPhong, TenPhong, Tang, PhuTrach)',
          desc: 'Lưu thông tin phòng máy (mỗi phòng có mã MaPhong duy nhất).'
        },
        {
          name: 'THIETBI',
          sig: 'THIETBI(MaTB, TenTB, SoLuong)',
          desc: 'Lưu danh mục thiết bị phần cứng (mỗi thiết bị có mã MaTB duy nhất).'
        },
        {
          name: 'BAOTRI',
          sig: 'BAOTRI(MaPhong, MaTB, NgayKiemTra, TinhTrang)',
          desc: 'Lưu lịch sử bảo trì theo từng phòng máy, từng thiết bị và ngày kiểm tra.'
        }
      ],
      sampleTable: {
        title: 'Bảng PHONGMAY (dữ liệu hiện có)',
        cols: ['MaPhong', 'TenPhong', 'Tang', 'PhuTrach'],
        rows: [
          ['PM01', 'Phòng Máy 01', 'Tầng 2', 'Thầy Hoàng Nam'],
          ['PM02', 'Phòng Máy 02', 'Tầng 2', 'Cô Thu Hà']
        ]
      },
      plannedTables: [
        { title: 'Cấu trúc dự kiến của bảng THIETBI', cols: ['MaTB', 'TenTB', 'SoLuong'] },
        { title: 'Cấu trúc dự kiến của bảng BAOTRI', cols: ['MaPhong', 'MaTB', 'NgayKiemTra', 'TinhTrang'] }
      ],
      q1: {
        items: [
          {
            label: 'a) Bảng PHONGMAY (0,25 điểm)',
            options: ['MaPhong', 'TenPhong', 'Tang', 'PhuTrach'],
            correct: 'MaPhong',
            explain: 'MaPhong phân biệt duy nhất từng phòng máy.'
          },
          {
            label: 'b) Bảng THIETBI (0,25 điểm)',
            options: ['MaTB', 'TenTB', 'SoLuong'],
            correct: 'MaTB',
            explain: 'MaTB là mã định danh duy nhất của mỗi loại thiết bị.'
          },
          {
            label: 'c) Bảng BAOTRI (0,25 điểm)',
            options: [
              'MaPhong',
              'MaTB',
              '(MaPhong, MaTB)',
              '(MaPhong, MaTB, NgayKiemTra)',
              'TinhTrang'
            ],
            correct: '(MaPhong, MaTB, NgayKiemTra)',
            explain:
              'Một thiết bị ở cùng phòng máy được kiểm tra nhiều ngày khác nhau -> khóa chính tổ hợp (MaPhong, MaTB, NgayKiemTra).'
          }
        ]
      },
      q2: {
        childTable: 'BAOTRI',
        aLabel: 'a) Khóa ngoại trong bảng BAOTRI (0,25 điểm)',
        aOptions: [
          'MaPhong và MaTB',
          'MaPhong và NgayKiemTra',
          'MaTB và TinhTrang',
          'NgayKiemTra và TinhTrang'
        ],
        aCorrect: 'MaPhong và MaTB',
        aExplain: 'BAOTRI có 2 khóa ngoại là MaPhong (tham chiếu PHONGMAY) và MaTB (tham chiếu THIETBI).',
        childCols: ['MaPhong', 'MaTB', 'NgayKiemTra', 'TinhTrang'],
        refTables: ['PHONGMAY', 'THIETBI', 'BAOTRI'],
        refCols: ['MaPhong', 'TenPhong', 'MaTB', 'TenTB', 'NgayKiemTra', 'TinhTrang'],
        expectedLinks: [
          { childCol: 'MaPhong', refTable: 'PHONGMAY', refCol: 'MaPhong' },
          { childCol: 'MaTB', refTable: 'THIETBI', refCol: 'MaTB' }
        ]
      },
      q3: {
        tableName: 'THIETBI',
        cols: [
          { name: 'MaTB', type: 'VARCHAR(10)', pk: true, notNull: true },
          { name: 'TenTB', type: 'VARCHAR(50)', pk: false, notNull: true },
          { name: 'SoLuong', type: 'INT', pk: false, notNull: false }
        ],
        targetRow: { MaTB: 'TB08', TenTB: 'May chieu HDMI', SoLuong: 4 },
        decoyRow: { MaTB: 'TB01', TenTB: 'Man hinh 24 inch', SoLuong: 35 },
        updateCol: 'SoLuong',
        updateVal: 6,
        prompts: {
          a: 'a) Tạo bảng THIETBI: MaTB (VARCHAR(10), khóa chính), TenTB (VARCHAR(50), NOT NULL), SoLuong (INT) (0,25 điểm - tự gõ)',
          b: "b) Thêm dòng vào THIETBI: MaTB = 'TB08', TenTB = 'May chieu HDMI', SoLuong = 4 (0,25 điểm - tự gõ)",
          c: "c) Cập nhật dữ liệu: Đổi SoLuong của thiết bị có MaTB = 'TB08' thành 6 (0,25 điểm - tự gõ)",
          d: "d) Xóa dữ liệu: Xóa dòng trong THIETBI có MaTB = 'TB08' (0,25 điểm - tự gõ)"
        },
        solutions: {
          a: `CREATE TABLE THIETBI (\n  MaTB VARCHAR(10) PRIMARY KEY,\n  TenTB VARCHAR(50) NOT NULL,\n  SoLuong INT\n);`,
          b: `INSERT INTO THIETBI (MaTB, TenTB, SoLuong)\nVALUES ('TB08', 'May chieu HDMI', 4);`,
          c: `UPDATE THIETBI\nSET SoLuong = 6\nWHERE MaTB = 'TB08';`,
          d: `DELETE FROM THIETBI\nWHERE MaTB = 'TB08';`
        }
      }
    },

    /* ==================== ĐỀ 05 ==================== */
    {
      id: 'de-05',
      code: 'Đề 05',
      title: 'Quản lí hội khỏe học đường',
      intro:
        'Ban tổ chức Hội khỏe Phù Đổng cấp trường xây dựng CSDL quan hệ quản lí vận động viên và kết quả thi đấu gồm 3 bảng:',
      tablesInfo: [
        {
          name: 'VANDONGVIEN',
          sig: 'VANDONGVIEN(MaVDV, HoTen, Lop, GioiTinh)',
          desc: 'Lưu thông tin vận động viên (mỗi vận động viên có mã MaVDV duy nhất).'
        },
        {
          name: 'MONTHIDAU',
          sig: 'MONTHIDAU(MaMon, TenMon, SoLuot)',
          desc: 'Lưu danh sách các môn thi đấu (mỗi môn có mã MaMon duy nhất).'
        },
        {
          name: 'KETQUA',
          sig: 'KETQUA(MaVDV, MaMon, VongThi, ThanhTich)',
          desc: 'Lưu thành tích theo từng vận động viên, từng môn thi đấu và từng vòng thi.'
        }
      ],
      sampleTable: {
        title: 'Bảng VANDONGVIEN (dữ liệu hiện có)',
        cols: ['MaVDV', 'HoTen', 'Lop', 'GioiTinh'],
        rows: [
          ['V01', 'Đỗ Minh Khang', '11A3', 'Nam'],
          ['V02', 'Võ Ngọc Hân', '11A6', 'Nữ']
        ]
      },
      plannedTables: [
        { title: 'Cấu trúc dự kiến của bảng MONTHIDAU', cols: ['MaMon', 'TenMon', 'SoLuot'] },
        { title: 'Cấu trúc dự kiến của bảng KETQUA', cols: ['MaVDV', 'MaMon', 'VongThi', 'ThanhTich'] }
      ],
      q1: {
        items: [
          {
            label: 'a) Bảng VANDONGVIEN (0,25 điểm)',
            options: ['MaVDV', 'HoTen', 'Lop', 'GioiTinh'],
            correct: 'MaVDV',
            explain: 'MaVDV định danh duy nhất mỗi vận động viên.'
          },
          {
            label: 'b) Bảng MONTHIDAU (0,25 điểm)',
            options: ['MaMon', 'TenMon', 'SoLuot'],
            correct: 'MaMon',
            explain: 'MaMon định danh duy nhất mỗi môn thi đấu.'
          },
          {
            label: 'c) Bảng KETQUA (0,25 điểm)',
            options: [
              'MaVDV',
              'MaMon',
              '(MaVDV, MaMon)',
              '(MaVDV, MaMon, VongThi)',
              'ThanhTich'
            ],
            correct: '(MaVDV, MaMon, VongThi)',
            explain:
              'Một vận động viên thi một môn qua nhiều vòng đấu khác nhau -> khóa chính tổ hợp (MaVDV, MaMon, VongThi).'
          }
        ]
      },
      q2: {
        childTable: 'KETQUA',
        aLabel: 'a) Khóa ngoại trong bảng KETQUA (0,25 điểm)',
        aOptions: [
          'MaVDV và MaMon',
          'MaVDV và VongThi',
          'MaMon và ThanhTich',
          'VongThi và ThanhTich'
        ],
        aCorrect: 'MaVDV và MaMon',
        aExplain: 'KETQUA có 2 khóa ngoại là MaVDV (tham chiếu VANDONGVIEN) và MaMon (tham chiếu MONTHIDAU).',
        childCols: ['MaVDV', 'MaMon', 'VongThi', 'ThanhTich'],
        refTables: ['VANDONGVIEN', 'MONTHIDAU', 'KETQUA'],
        refCols: ['MaVDV', 'HoTen', 'MaMon', 'TenMon', 'VongThi', 'ThanhTich'],
        expectedLinks: [
          { childCol: 'MaVDV', refTable: 'VANDONGVIEN', refCol: 'MaVDV' },
          { childCol: 'MaMon', refTable: 'MONTHIDAU', refCol: 'MaMon' }
        ]
      },
      q3: {
        tableName: 'MONTHIDAU',
        cols: [
          { name: 'MaMon', type: 'VARCHAR(10)', pk: true, notNull: true },
          { name: 'TenMon', type: 'VARCHAR(50)', pk: false, notNull: true },
          { name: 'SoLuot', type: 'INT', pk: false, notNull: false }
        ],
        targetRow: { MaMon: 'M06', TenMon: 'Cau long don', SoLuot: 3 },
        decoyRow: { MaMon: 'M01', TenMon: 'Chay 100m', SoLuot: 2 },
        updateCol: 'SoLuot',
        updateVal: 5,
        prompts: {
          a: 'a) Tạo bảng MONTHIDAU: MaMon (VARCHAR(10), khóa chính), TenMon (VARCHAR(50), NOT NULL), SoLuot (INT) (0,25 điểm - tự gõ)',
          b: "b) Thêm dòng vào MONTHIDAU: MaMon = 'M06', TenMon = 'Cau long don', SoLuot = 3 (0,25 điểm - tự gõ)",
          c: "c) Cập nhật dữ liệu: Đổi SoLuot của môn có MaMon = 'M06' thành 5 (0,25 điểm - tự gõ)",
          d: "d) Xóa dữ liệu: Xóa dòng trong MONTHIDAU có MaMon = 'M06' (0,25 điểm - tự gõ)"
        },
        solutions: {
          a: `CREATE TABLE MONTHIDAU (\n  MaMon VARCHAR(10) PRIMARY KEY,\n  TenMon VARCHAR(50) NOT NULL,\n  SoLuot INT\n);`,
          b: `INSERT INTO MONTHIDAU (MaMon, TenMon, SoLuot)\nVALUES ('M06', 'Cau long don', 3);`,
          c: `UPDATE MONTHIDAU\nSET SoLuot = 5\nWHERE MaMon = 'M06';`,
          d: `DELETE FROM MONTHIDAU\nWHERE MaMon = 'M06';`
        }
      }
    },

    /* ==================== ĐỀ 06 — HƯỚNG DẪN TỪNG LI TỪNG TÍ ==================== */
    {
      id: 'de-06-guide',
      code: 'Đề 06 · Hướng dẫn',
      isGuided: true,
      title: 'Hướng dẫn từng li từng tí — Quản lí bán hàng căng-tin',
      intro:
        'Đây là đề hướng dẫn từng bước (không giới hạn thời gian, không tính thoát tab). Học thuộc công thức ở Đề 06 này, bạn sẽ làm trọn 2,50/2,50 điểm cho tất cả Đề 01–05 và đề kiểm tra thật ngày mai! Xét CSDL căng-tin gồm 3 bảng:',
      tablesInfo: [
        {
          name: 'KHACHHANG',
          sig: 'KHACHHANG(MaKH, HoTen, Lop, SDT)',
          desc: 'Lưu thông tin học sinh mua hàng (mỗi khách có mã MaKH duy nhất).'
        },
        {
          name: 'SANPHAM',
          sig: 'SANPHAM(MaSP, TenSP, DonGia)',
          desc: 'Lưu danh mục đồ ăn/uống (mỗi sản phẩm có mã MaSP duy nhất).'
        },
        {
          name: 'HOADON',
          sig: 'HOADON(MaKH, MaSP, NgayMua, SoLuong)',
          desc: 'Lưu lượt mua theo từng khách hàng, từng sản phẩm và ngày mua.'
        }
      ],
      sampleTable: {
        title: 'Bảng KHACHHANG (dữ liệu hiện có)',
        cols: ['MaKH', 'HoTen', 'Lop', 'SDT'],
        rows: [
          ['KH01', 'Nguyễn Thảo My', '11A4', '0901234567'],
          ['KH02', 'Lê Hoàng Phúc', '11A10', '0919876543']
        ]
      },
      plannedTables: [
        { title: 'Cấu trúc dự kiến của bảng SANPHAM', cols: ['MaSP', 'TenSP', 'DonGia'] },
        { title: 'Cấu trúc dự kiến của bảng HOADON', cols: ['MaKH', 'MaSP', 'NgayMua', 'SoLuong'] }
      ],
      guideNotes: {
        overview: [
          'Nhìn 3 bảng trong MỌI đề thi, luôn có 2 bảng gốc (chứa mã định danh riêng: MaKH, MaSP) và 1 bảng liên kết ở cuối (chứa cả 2 mã đó + 1 cột thời điểm/đợt + 1 cột số liệu).',
          'Bảng 1 & Bảng 2: Đề ghi "mỗi ... có mã Ma... duy nhất" -> cột Ma... đứng đầu CHẮC CHẮN là Khóa chính.',
          'Bảng 3 (bảng liên kết): Chứa 2 mã của bảng 1 & 2 -> đó là 2 Khóa ngoại. Còn Khóa chính của bảng 3 là bộ 3 cột (MãBảng1, MãBảng2, CộtThờiĐiểm/Đợt) — KHÔNG chọn cột số liệu cuối cùng (như SoLuong, DiemSo, TinhTrang...).'
        ],
        q1: [
          'Câu 1a (Bảng KHACHHANG): Đề nói rõ "mỗi khách có mã MaKH duy nhất" -> chọn ngay MaKH.',
          'Câu 1b (Bảng SANPHAM): Đề nói rõ "mỗi sản phẩm có mã MaSP duy nhất" -> chọn ngay MaSP.',
          'Câu 1c (Bảng HOADON — dễ sai nhất!): Một khách hàng KH01 có thể mua sản phẩm SP01 vào ngày 10/12 rồi ngày 11/12 lại mua tiếp SP01. Nếu chỉ lấy (MaKH, MaSP) sẽ bị TRÙNG. Vì vậy phải gộp thêm NgayMua thành khóa chính tổ hợp 3 cột: (MaKH, MaSP, NgayMua). Áp dụng y hệt cho Đề 01–05: (MaNhom, MaDA, DotBaoCao), (MaDG, MaSach, NgayMuon), (MaHS, MaCLB, HocKi)...'
        ],
        q2a: 'Mẹo chọn Câu 2a: Bảng thứ 3 (HOADON) mượn khóa chính của Bảng 1 (MaKH) và Bảng 2 (MaSP) để liên kết -> 2 khóa ngoại luôn là "MaKH và MaSP". Không bao giờ chọn NgayMua hay SoLuong làm khóa ngoại.',
        q2bc: [
          'Mẹo điền 3 ô liên kết tham chiếu (Câu 2b & 2c):',
          '• Ô 1 (Trường ở HOADON): Chọn 1 trong 2 khóa ngoại vừa tìm ở 2a (lần 1 chọn MaKH, lần 2 chọn MaSP).',
          '• Ô 2 (Bảng tham chiếu): Hỏi "Cột mã này là khóa chính của bảng gốc nào?" -> MaKH thuộc bảng KHACHHANG; MaSP thuộc bảng SANPHAM.',
          '• Ô 3 (Trường tham chiếu): Chọn đúng tên cột khóa chính ở bảng gốc (thường trùng tên với Ô 1: MaKH hoặc MaSP).',
          '• Kiểm tra nhanh bằng dòng xem trước: HOADON.MaKH → KHACHHANG.MaKH và HOADON.MaSP → SANPHAM.MaSP. Thứ tự câu 2b và 2c đảo ngược cho nhau vẫn được chấm đúng!'
        ],
        q3: {
          a: {
            formula: 'CREATE TABLE <TenBang> (\n  <Cot1> <Kieu1> PRIMARY KEY,\n  <Cot2> <Kieu2> NOT NULL,\n  <Cot3> <Kieu3>\n);',
            steps: [
              'Bước 1: Gõ "CREATE TABLE SANPHAM (" — tên bảng khớp đúng đề bài.',
              'Bước 2: Liệt kê từng cột theo mẫu: TenCot KieuDuLieu RangBuoc, cách nhau bằng dấu phẩy (,). Cụ thể: MaSP VARCHAR(10) PRIMARY KEY, rồi xuống dòng TenSP VARCHAR(50) NOT NULL, rồi xuống dòng DonGia INT.',
              'Bước 3: Cột CUỐI CÙNG (DonGia INT) KHÔNG có dấu phẩy phía sau! Đóng ngoặc và chấm phẩy: );',
              'Lỗi hay mất điểm: Sai chính tả VARCHAR / PRIMARY KEY / NOT NULL, hoặc dư dấu phẩy ở dòng cuối cùng.'
            ]
          },
          b: {
            formula: "INSERT INTO <TenBang> (<Cot1>, <Cot2>, <Cot3>)\nVALUES ('<Chuoi1>', '<Chuoi2>', <So3>);",
            steps: [
              'Bước 1: Gõ "INSERT INTO SANPHAM (MaSP, TenSP, DonGia)" — liệt kê đúng thứ tự 3 cột của bảng.',
              'Bước 2: Xuống dòng gõ "VALUES (" rồi điền 3 giá trị theo đúng thứ tự cột.',
              "Bước 3: QUY TẮC NHÁY ĐƠN: Cột kiểu chữ (VARCHAR) bắt buộc bọc trong dấu nháy đơn: 'SP04', 'Tra sua tran chau'. Cột kiểu số (INT) viết thẳng con số KHÔNG có nháy: 20000.",
              'Bước 4: Đóng ngoặc và chấm phẩy );'
            ]
          },
          c: {
            formula: "UPDATE <TenBang>\nSET <CotCanSua> = <GiaTriMoi>\nWHERE <CotKhoaChinh> = '<MaCanSua>';",
            steps: [
              'Bước 1: Gõ "UPDATE SANPHAM" — tên bảng cần sửa dữ liệu.',
              'Bước 2: Gõ "SET DonGia = 25000" — cột muốn đổi và giá trị mới (số không cần nháy đơn; nếu là chữ mới bọc nháy đơn).',
              "Bước 3: BẮT BUỘC có dòng điều kiện: WHERE MaSP = 'SP04'; (nếu quên WHERE, hệ thống sẽ sửa giá của TẤT CẢ sản phẩm trong bảng và bị 0 điểm!)."
            ]
          },
          d: {
            formula: "DELETE FROM <TenBang>\nWHERE <CotKhoaChinh> = '<MaCanXoa>';",
            steps: [
              'Bước 1: Gõ đúng từ khóa "DELETE FROM SANPHAM" (chú ý: KHÔNG viết DELETE TABLE hay DROP TABLE).',
              "Bước 2: BẮT BUỘC có dòng điều kiện: WHERE MaSP = 'SP04'; (quên WHERE sẽ xóa sạch toàn bộ dữ liệu bảng và bị 0 điểm!)."
            ]
          }
        }
      },
      q1: {
        items: [
          {
            label: 'a) Bảng KHACHHANG (0,25 điểm)',
            options: ['MaKH', 'HoTen', 'Lop', 'SDT'],
            correct: 'MaKH',
            explain: 'MaKH định danh duy nhất mỗi khách hàng.'
          },
          {
            label: 'b) Bảng SANPHAM (0,25 điểm)',
            options: ['MaSP', 'TenSP', 'DonGia'],
            correct: 'MaSP',
            explain: 'MaSP định danh duy nhất mỗi sản phẩm.'
          },
          {
            label: 'c) Bảng HOADON (0,25 điểm)',
            options: [
              'MaKH',
              'MaSP',
              '(MaKH, MaSP)',
              '(MaKH, MaSP, NgayMua)',
              'SoLuong'
            ],
            correct: '(MaKH, MaSP, NgayMua)',
            explain:
              'Một khách có thể mua cùng một sản phẩm vào nhiều ngày khác nhau -> cần khóa chính tổ hợp 3 cột (MaKH, MaSP, NgayMua).'
          }
        ]
      },
      q2: {
        childTable: 'HOADON',
        aLabel: 'a) Khóa ngoại trong bảng HOADON (0,25 điểm)',
        aOptions: [
          'MaKH và MaSP',
          'MaKH và NgayMua',
          'MaSP và SoLuong',
          'NgayMua và SoLuong'
        ],
        aCorrect: 'MaKH và MaSP',
        aExplain: 'HOADON có 2 khóa ngoại là MaKH (tham chiếu KHACHHANG) và MaSP (tham chiếu SANPHAM).',
        childCols: ['MaKH', 'MaSP', 'NgayMua', 'SoLuong'],
        refTables: ['KHACHHANG', 'SANPHAM', 'HOADON'],
        refCols: ['MaKH', 'HoTen', 'MaSP', 'TenSP', 'NgayMua', 'SoLuong'],
        expectedLinks: [
          { childCol: 'MaKH', refTable: 'KHACHHANG', refCol: 'MaKH' },
          { childCol: 'MaSP', refTable: 'SANPHAM', refCol: 'MaSP' }
        ]
      },
      q3: {
        tableName: 'SANPHAM',
        cols: [
          { name: 'MaSP', type: 'VARCHAR(10)', pk: true, notNull: true },
          { name: 'TenSP', type: 'VARCHAR(50)', pk: false, notNull: true },
          { name: 'DonGia', type: 'INT', pk: false, notNull: false }
        ],
        targetRow: { MaSP: 'SP04', TenSP: 'Tra sua tran chau', DonGia: 20000 },
        decoyRow: { MaSP: 'SP01', TenSP: 'Banh mi trung', DonGia: 15000 },
        updateCol: 'DonGia',
        updateVal: 25000,
        prompts: {
          a: 'a) Tạo bảng SANPHAM: MaSP (VARCHAR(10), khóa chính), TenSP (VARCHAR(50), NOT NULL), DonGia (INT) (0,25 điểm - tự gõ)',
          b: "b) Thêm dòng vào SANPHAM: MaSP = 'SP04', TenSP = 'Tra sua tran chau', DonGia = 20000 (0,25 điểm - tự gõ)",
          c: "c) Cập nhật dữ liệu: Đổi DonGia của sản phẩm có MaSP = 'SP04' thành 25000 (0,25 điểm - tự gõ)",
          d: "d) Xóa dữ liệu: Xóa dòng trong SANPHAM có MaSP = 'SP04' (0,25 điểm - tự gõ)"
        },
        solutions: {
          a: `CREATE TABLE SANPHAM (\n  MaSP VARCHAR(10) PRIMARY KEY,\n  TenSP VARCHAR(50) NOT NULL,\n  DonGia INT\n);`,
          b: `INSERT INTO SANPHAM (MaSP, TenSP, DonGia)\nVALUES ('SP04', 'Tra sua tran chau', 20000);`,
          c: `UPDATE SANPHAM\nSET DonGia = 25000\nWHERE MaSP = 'SP04';`,
          d: `DELETE FROM SANPHAM\nWHERE MaSP = 'SP04';`
        }
      }
    }
  ];

  global.PRACTICE_EXAMS = PRACTICE_EXAMS;
})(typeof window !== 'undefined' ? window : globalThis);
