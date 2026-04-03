-- 1. Tạo Database
CREATE DATABASE AntiScamDB;
GO

USE AntiScamDB;
GO

-- =============================================
-- NHÓM 1: QUẢN LÝ HỆ THỐNG & NGƯỜI DÙNG
-- =============================================

-- Bảng Phân quyền (Roles)
-- Dựa trên Class: Role
CREATE TABLE Roles (
    RoleID VARCHAR(50) PRIMARY KEY,
    RoleName NVARCHAR(100) NOT NULL -- Sử dụng NVARCHAR để lưu tiếng Việt
);
GO

-- Bảng Người dùng (Users)
CREATE TABLE Users (
    UserID VARCHAR(50) PRIMARY KEY,
    FullName NVARCHAR(255),
    Email VARCHAR(255) NOT NULL UNIQUE,
    PasswordHash VARCHAR(255) NOT NULL,
    RoleID VARCHAR(50),
    Status VARCHAR(50) DEFAULT 'Active', -- Active, Locked
    CreatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_Users_Roles FOREIGN KEY (RoleID) REFERENCES Roles(RoleID)
);
GO

-- Bảng Nhật ký hệ thống (AuditLogs)
CREATE TABLE AuditLogs (
    LogID VARCHAR(50) PRIMARY KEY,
    UserID VARCHAR(50),
    Action NVARCHAR(255),
    Detail NVARCHAR(MAX),
    CreatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_AuditLogs_Users FOREIGN KEY (UserID) REFERENCES Users(UserID)
);
GO

-- =============================================
-- NHÓM 2: CHATBOT & TRI THỨC
-- =============================================

-- Bảng Lịch sử Chat (ChatHistory)
CREATE TABLE ChatHistory (
    ChatID VARCHAR(50) PRIMARY KEY,
    UserID VARCHAR(50),
    Message NVARCHAR(MAX),
    BotReply NVARCHAR(MAX),
    CreatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_ChatHistory_Users FOREIGN KEY (UserID) REFERENCES Users(UserID)
);
GO

-- =============================================
-- NHÓM 3: CẢNH BÁO LỪA ĐẢO (SCAM DETECTION)
-- =============================================

-- Bảng Báo cáo lừa đảo (ScamReports)
CREATE TABLE ScamReports (
    ReportID VARCHAR(50) PRIMARY KEY,
    UserID VARCHAR(50),
    Content NVARCHAR(MAX),
    Type NVARCHAR(100), -- Ví dụ: Giả mạo ngân hàng, Phishing...
    EvidenceURL NVARCHAR(500),
    RiskScore INT,
    Status NVARCHAR(50) DEFAULT N'Pending', -- Pending, Approved, Rejected
    CreatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_ScamReports_Users FOREIGN KEY (UserID) REFERENCES Users(UserID)
);
GO

-- Bảng Danh sách đen (BlackList)
-- Kết hợp BlackList, BlackListURL, BlackListPhone thành một bảng (Single Table Inheritance)
CREATE TABLE BlackList (
    BlacklistID VARCHAR(50) PRIMARY KEY,
    ReportID VARCHAR(50),
    Type VARCHAR(50) NOT NULL, -- 'URL' hoặc 'Phone'
    Value NVARCHAR(255) NOT NULL, -- Số điện thoại hoặc Đường link
    Reason NVARCHAR(MAX),
    Source NVARCHAR(255),
    CreatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_BlackList_ScamReports FOREIGN KEY (ReportID) REFERENCES ScamReports(ReportID)
);
GO

-- Bảng Từ khóa lừa đảo (ScamKeyWords)
CREATE TABLE ScamKeyWords (
    ID VARCHAR(50) PRIMARY KEY,
    Keyword NVARCHAR(255) NOT NULL,
    Weight INT, -- Trọng số rủi ro
    Category NVARCHAR(100)
);
GO

-- =============================================
-- NHÓM 4: KIỂM CHỨNG TIN TỨC (FACT CHECKING)
-- =============================================

-- Bảng Yêu cầu kiểm chứng (FactCheckRequests)
CREATE TABLE FactCheckRequests (
    RequestID VARCHAR(50) PRIMARY KEY,
    UserID VARCHAR(50),
    InputText NVARCHAR(MAX),
    InputURL NVARCHAR(500),
    Status NVARCHAR(50),
    CreatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_FactCheckRequests_Users FOREIGN KEY (UserID) REFERENCES Users(UserID)
);
GO

-- Bảng Kết quả kiểm chứng (FactCheckResults)
CREATE TABLE FactCheckResults (
    ResultID VARCHAR(50) PRIMARY KEY,
    RequestID VARCHAR(50),
    Verdict NVARCHAR(100), -- Kết luận: Đúng, Sai, Tin giả...
    Confidence NVARCHAR(50), -- Độ tin cậy: Cao, Thấp
    Explanation NVARCHAR(MAX),
    CreatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_FactCheckResults_Requests FOREIGN KEY (RequestID) REFERENCES FactCheckRequests(RequestID)
);
GO

-- Bảng Nguồn tham khảo (FactCheckSources)
CREATE TABLE FactCheckSources (
    SourceID VARCHAR(50) PRIMARY KEY,
    ResultID VARCHAR(50),
    Title NVARCHAR(255),
    Link NVARCHAR(500),
    Publisher NVARCHAR(255),
    CONSTRAINT FK_FactCheckSources_Results FOREIGN KEY (ResultID) REFERENCES FactCheckResults(ResultID)
);
GO

-- Bảng Kho tri thức Chatbot (KnowledgeBase)
CREATE TABLE KnowledgeBase (
    KBID VARCHAR(50) PRIMARY KEY,
    ResultID VARCHAR(50), -- Liên kết với kết quả kiểm chứng (Nullable)
    Question NVARCHAR(MAX) NOT NULL,
    Answer NVARCHAR(MAX) NOT NULL,
    Tag NVARCHAR(100),
    UpdatedAt DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_KnowledgeBase_FactCheckResults FOREIGN KEY (ResultID) REFERENCES FactCheckResults(ResultID)
);
GO