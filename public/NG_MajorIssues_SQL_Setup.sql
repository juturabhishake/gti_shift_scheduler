-- ====================================================================
-- NG Major Issues Tracking Record - Full Database Setup Script
-- Tables: tbl_IssueDropdownMaster, tbl_MajorIssues, tbl_IssueHandlerStatus, tbl_IssueAttachments, tbl_IssueLogs
-- Both MajorIssues_id (INT) & IssueNumber (NVARCHAR) stored in all child tables
-- ====================================================================

IF OBJECT_ID('dbo.tbl_IssueDropdownMaster', 'U') IS NOT NULL
    DROP TABLE dbo.tbl_IssueDropdownMaster;
GO

CREATE TABLE dbo.tbl_IssueDropdownMaster (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    FieldName NVARCHAR(100) NOT NULL,
    Options NVARCHAR(MAX) NOT NULL
);
GO

INSERT INTO dbo.tbl_IssueDropdownMaster (FieldName, Options) VALUES
('RaisedSection', 'Production,Quality,MM,FM,TC,IE'),
('ResponsibleSection', 'Production,Quality,MM,FM,TC,IE'),
('SubSection', 'MS1,MS2,MS3-1,MS3-2,TC,IE'),
('TypeOfRequest', 'New,Issue'),
('EffectsOn', 'Q,C,D,S,M'),
('PriorityCategory', 'Important and Urgent,Important But not Urgent,Not Important But Urgent,Not Important and Not urgent'),
('SubmissionStatus', 'Submitted,Rejected,Solved'),
('TaskCompletionStatusByHandler', 'Closed,In Progress,Open,Terminated'),
('TaskCompletionStatusByPPC', 'Closed,In Progress,Open,Terminated');
GO

-- --------------------------------------------------------------------
-- 1. Main Issues Table
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.tbl_MajorIssues', 'U') IS NOT NULL
    DROP TABLE dbo.tbl_MajorIssues;
GO

CREATE TABLE dbo.tbl_MajorIssues (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    SNo INT,
    IssueNumber NVARCHAR(50),
    DateRaised DATE,
    TimeRaised TIME,
    RaisedSection NVARCHAR(50),
    SubSection NVARCHAR(50),
    RaisedPersonId NVARCHAR(50),
    RaisedPersonName NVARCHAR(100),
    TypeOfRequest NVARCHAR(50),
    Description NVARCHAR(MAX),
    EffectsOn NVARCHAR(50),
    ResponsibleSection NVARCHAR(50),
    FirstLevelInformedId NVARCHAR(50),
    FirstLevelInformedName NVARCHAR(100),
    ResponsibleSectionHeadId NVARCHAR(MAX),
    ResponsibleSectionHeadName NVARCHAR(MAX),
    PriorityCategory NVARCHAR(100),
    ExpectedTargetDate DATE,
    SubmissionStatus NVARCHAR(50),
    HandlerGivenTarget DATE,
    ActualTaskCompletionDate DATE,
    TaskCompletionStatusByHandler NVARCHAR(50),
    TaskCompletionStatusByPPC NVARCHAR(50),
    TaskCompletionPeriod NVARCHAR(50),
    CreatedBy NVARCHAR(100),
    CreatedAt DATETIME DEFAULT GETDATE(),
    UpdatedBy NVARCHAR(100),
    UpdatedAt DATETIME DEFAULT GETDATE()
);
GO

-- --------------------------------------------------------------------
-- 2. Handler Status Table (with MajorIssues_id & IssueNumber)
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.tbl_IssueHandlerStatus', 'U') IS NOT NULL
    DROP TABLE dbo.tbl_IssueHandlerStatus;
GO

CREATE TABLE dbo.tbl_IssueHandlerStatus (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    MajorIssues_id INT NULL,
    IssueNumber NVARCHAR(50) NOT NULL,
    HandlerEmpId NVARCHAR(50) NOT NULL,
    HandlerName NVARCHAR(100) NOT NULL,
    Status NVARCHAR(50) NOT NULL DEFAULT 'Open',
    CreatedAt DATETIME DEFAULT GETDATE(),
    UpdatedAt DATETIME DEFAULT GETDATE()
);
GO

-- --------------------------------------------------------------------
-- 3. Attachments Table (with MajorIssues_id & IssueNumber)
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.tbl_IssueAttachments', 'U') IS NOT NULL
    DROP TABLE dbo.tbl_IssueAttachments;
GO

CREATE TABLE dbo.tbl_IssueAttachments (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    MajorIssues_id INT NULL,
    IssueNumber NVARCHAR(50) NOT NULL,
    FileName NVARCHAR(255) NOT NULL,
    FilePath NVARCHAR(500) NOT NULL,
    FileType NVARCHAR(50) NULL,
    FileSize INT NULL,
    CreatedBy NVARCHAR(100) NOT NULL,
    CreatedAt DATETIME DEFAULT GETDATE()
);
GO

-- --------------------------------------------------------------------
-- 4. Logs Table (with MajorIssues_id & IssueNumber)
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.tbl_IssueLogs', 'U') IS NOT NULL
    DROP TABLE dbo.tbl_IssueLogs;
GO

CREATE TABLE dbo.tbl_IssueLogs (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    MajorIssues_id INT NULL,
    IssueNumber NVARCHAR(50) NOT NULL,
    LogType NVARCHAR(50) NOT NULL, -- 'CREATE', 'FIELD_CHANGE', 'COMMENT', 'ATTACHMENT', 'STATUS_CHANGE'
    FieldName NVARCHAR(100) NULL,
    OldValue NVARCHAR(MAX) NULL,
    NewValue NVARCHAR(MAX) NULL,
    Comment NVARCHAR(MAX) NULL,
    CreatedBy NVARCHAR(100) NOT NULL,
    CreatedAt DATETIME DEFAULT GETDATE()
);
GO

-- --------------------------------------------------------------------
-- Stored Procedure: sp_GetIssueDropdowns
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.sp_GetIssueDropdowns', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetIssueDropdowns;
GO

CREATE PROCEDURE dbo.sp_GetIssueDropdowns
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM dbo.tbl_IssueDropdownMaster;
END;
GO

-- --------------------------------------------------------------------
-- Stored Procedure: sp_SaveMajorIssue
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.sp_SaveMajorIssue', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_SaveMajorIssue;
GO

CREATE OR ALTER PROCEDURE dbo.sp_SaveMajorIssue
    @Id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL,
    @DateRaised DATE = NULL,
    @TimeRaised TIME = NULL,
    @RaisedSection NVARCHAR(50) = NULL,
    @SubSection NVARCHAR(50) = NULL,
    @RaisedPersonId NVARCHAR(50) = NULL,
    @RaisedPersonName NVARCHAR(100) = NULL,
    @TypeOfRequest NVARCHAR(50) = NULL,
    @Description NVARCHAR(MAX) = NULL,
    @EffectsOn NVARCHAR(50) = NULL,
    @ResponsibleSection NVARCHAR(50) = NULL,
    @FirstLevelInformedId NVARCHAR(50) = NULL,
    @FirstLevelInformedName NVARCHAR(100) = NULL,
    @ResponsibleSectionHeadId NVARCHAR(MAX) = NULL,
    @ResponsibleSectionHeadName NVARCHAR(MAX) = NULL,
    @PriorityCategory NVARCHAR(100) = NULL,
    @ExpectedTargetDate DATE = NULL,
    @SubmissionStatus NVARCHAR(50) = NULL,
    @HandlerGivenTarget DATE = NULL,
    @ActualTaskCompletionDate DATE = NULL,
    @TaskCompletionStatusByHandler NVARCHAR(50) = NULL,
    @TaskCompletionStatusByPPC NVARCHAR(50) = NULL,
    @TaskCompletionPeriod NVARCHAR(50) = NULL,
    @UserTag NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @DateRaised IS NOT NULL AND @ActualTaskCompletionDate IS NOT NULL
        SET @TaskCompletionPeriod = CAST(DATEDIFF(DAY, @DateRaised, @ActualTaskCompletionDate) AS NVARCHAR(20)) + ' days';

    IF @Id IS NOT NULL AND @Id > 0 AND EXISTS (SELECT 1 FROM dbo.tbl_MajorIssues WHERE Id = @Id)
    BEGIN
        DECLARE @OldPriority NVARCHAR(100), @OldSubStatus NVARCHAR(50),
                @OldPPCStatus NVARCHAR(50), @OldHandlerStatus NVARCHAR(50), @OldHead NVARCHAR(MAX),
                @OldTargetDate DATE, @OldHandlerTarget DATE, @OldActualDate DATE;

        SELECT
            @OldPriority = PriorityCategory,
            @OldSubStatus = SubmissionStatus,
            @OldPPCStatus = TaskCompletionStatusByPPC,
            @OldHandlerStatus = TaskCompletionStatusByHandler,
            @OldHead = ResponsibleSectionHeadName,
            @OldTargetDate = ExpectedTargetDate,
            @OldHandlerTarget = HandlerGivenTarget,
            @OldActualDate = ActualTaskCompletionDate
        FROM dbo.tbl_MajorIssues WHERE Id = @Id;

        DECLARE @Changes NVARCHAR(MAX) = '';

        IF @PriorityCategory IS NOT NULL AND ISNULL(@OldPriority, '') <> @PriorityCategory
            SET @Changes = @Changes + 'Priority Category: From "' + ISNULL(@OldPriority, 'None') + '" To "' + @PriorityCategory + '"' + CHAR(10);

        IF @SubmissionStatus IS NOT NULL AND ISNULL(@OldSubStatus, '') <> @SubmissionStatus
            SET @Changes = @Changes + 'Submission Status: From "' + ISNULL(@OldSubStatus, 'None') + '" To "' + @SubmissionStatus + '"' + CHAR(10);

        IF @ExpectedTargetDate IS NOT NULL AND ISNULL(@OldTargetDate, '1900-01-01') <> @ExpectedTargetDate
            SET @Changes = @Changes + 'Expected Target Date: From "' + ISNULL(CONVERT(VARCHAR(10), @OldTargetDate, 120), 'None') + '" To "' + CONVERT(VARCHAR(10), @ExpectedTargetDate, 120) + '"' + CHAR(10);

        IF @HandlerGivenTarget IS NOT NULL AND ISNULL(@OldHandlerTarget, '1900-01-01') <> @HandlerGivenTarget
            SET @Changes = @Changes + 'Handler Target Date: From "' + ISNULL(CONVERT(VARCHAR(10), @OldHandlerTarget, 120), 'None') + '" To "' + CONVERT(VARCHAR(10), @HandlerGivenTarget, 120) + '"' + CHAR(10);

        IF @ActualTaskCompletionDate IS NOT NULL AND ISNULL(@OldActualDate, '1900-01-01') <> @ActualTaskCompletionDate
            SET @Changes = @Changes + 'Actual Completion Date: From "' + ISNULL(CONVERT(VARCHAR(10), @OldActualDate, 120), 'None') + '" To "' + CONVERT(VARCHAR(10), @ActualTaskCompletionDate, 120) + '"' + CHAR(10);

        IF @TaskCompletionStatusByPPC IS NOT NULL AND ISNULL(@OldPPCStatus, '') <> @TaskCompletionStatusByPPC
            SET @Changes = @Changes + 'PPC Completion Status: From "' + ISNULL(@OldPPCStatus, 'None') + '" To "' + @TaskCompletionStatusByPPC + '"' + CHAR(10);

        IF @TaskCompletionStatusByHandler IS NOT NULL AND ISNULL(@OldHandlerStatus, '') <> @TaskCompletionStatusByHandler
            SET @Changes = @Changes + 'Handler Completion Status: From "' + ISNULL(@OldHandlerStatus, 'None') + '" To "' + @TaskCompletionStatusByHandler + '"' + CHAR(10);

        IF @ResponsibleSectionHeadName IS NOT NULL AND ISNULL(@OldHead, '') <> @ResponsibleSectionHeadName
            SET @Changes = @Changes + 'Responsible Section Head: From "' + ISNULL(@OldHead, 'None') + '" To "' + @ResponsibleSectionHeadName + '"' + CHAR(10);

        IF LTRIM(RTRIM(@Changes)) <> ''
        BEGIN
            INSERT INTO dbo.tbl_IssueLogs (
                MajorIssues_id, IssueNumber, LogType, FieldName, OldValue, NewValue, Comment, CreatedBy
            )
            VALUES (
                @Id, @IssueNumber, 'FIELD_CHANGE', 'Issue Updates', NULL, NULL, LTRIM(RTRIM(@Changes)), @UserTag
            );
        END

        UPDATE dbo.tbl_MajorIssues SET
            IssueNumber = COALESCE(@IssueNumber, IssueNumber),
            DateRaised = COALESCE(@DateRaised, DateRaised),
            TimeRaised = COALESCE(@TimeRaised, TimeRaised),
            RaisedSection = COALESCE(@RaisedSection, RaisedSection),
            SubSection = COALESCE(@SubSection, SubSection),
            RaisedPersonId = COALESCE(@RaisedPersonId, RaisedPersonId),
            RaisedPersonName = COALESCE(@RaisedPersonName, RaisedPersonName),
            TypeOfRequest = COALESCE(@TypeOfRequest, TypeOfRequest),
            Description = COALESCE(@Description, Description),
            EffectsOn = COALESCE(@EffectsOn, EffectsOn),
            ResponsibleSection = COALESCE(@ResponsibleSection, ResponsibleSection),
            FirstLevelInformedId = COALESCE(@FirstLevelInformedId, FirstLevelInformedId),
            FirstLevelInformedName = COALESCE(@FirstLevelInformedName, FirstLevelInformedName),
            ResponsibleSectionHeadId = COALESCE(@ResponsibleSectionHeadId, ResponsibleSectionHeadId),
            ResponsibleSectionHeadName = COALESCE(@ResponsibleSectionHeadName, ResponsibleSectionHeadName),
            PriorityCategory = COALESCE(@PriorityCategory, PriorityCategory),
            ExpectedTargetDate = COALESCE(@ExpectedTargetDate, ExpectedTargetDate),
            SubmissionStatus = COALESCE(@SubmissionStatus, SubmissionStatus),
            HandlerGivenTarget = COALESCE(@HandlerGivenTarget, HandlerGivenTarget),
            ActualTaskCompletionDate = COALESCE(@ActualTaskCompletionDate, ActualTaskCompletionDate),
            TaskCompletionStatusByHandler = COALESCE(@TaskCompletionStatusByHandler, TaskCompletionStatusByHandler),
            TaskCompletionStatusByPPC = COALESCE(@TaskCompletionStatusByPPC, TaskCompletionStatusByPPC),
            TaskCompletionPeriod = COALESCE(@TaskCompletionPeriod, TaskCompletionPeriod),
            UpdatedBy = @UserTag,
            UpdatedAt = GETDATE()
        WHERE Id = @Id;

        SELECT
            @Id AS Id,
            @Id AS NewId,
            COALESCE(@IssueNumber, IssueNumber) AS IssueNumber,
            SNo,
            CreatedBy,
            CreatedAt,
            UpdatedBy,
            UpdatedAt
        FROM dbo.tbl_MajorIssues WHERE Id = @Id;
    END
    ELSE
    BEGIN
        DECLARE @SNo INT;
        SELECT @SNo = ISNULL(MAX(SNo), 0) + 1 FROM dbo.tbl_MajorIssues;

        IF @IssueNumber IS NULL OR LTRIM(RTRIM(@IssueNumber)) = ''
        BEGIN
            DECLARE @DatePrefix NVARCHAR(6) = FORMAT(ISNULL(@DateRaised, GETDATE()), 'ddMMyy');
            DECLARE @NextSeq INT;
            SELECT @NextSeq = ISNULL(MAX(TRY_CAST(RIGHT(IssueNumber, 2) AS INT)), 0) + 1
            FROM dbo.tbl_MajorIssues WHERE IssueNumber LIKE @DatePrefix + '%';
            SET @IssueNumber = @DatePrefix + RIGHT('00' + CAST(@NextSeq AS NVARCHAR(2)), 2);
        END

        INSERT INTO dbo.tbl_MajorIssues (
            SNo, IssueNumber, DateRaised, TimeRaised, RaisedSection, SubSection,
            RaisedPersonId, RaisedPersonName, TypeOfRequest, Description, EffectsOn,
            ResponsibleSection, FirstLevelInformedId, FirstLevelInformedName,
            ResponsibleSectionHeadId, ResponsibleSectionHeadName, PriorityCategory,
            ExpectedTargetDate, SubmissionStatus, HandlerGivenTarget, ActualTaskCompletionDate,
            TaskCompletionStatusByHandler, TaskCompletionStatusByPPC, TaskCompletionPeriod,
            CreatedBy, CreatedAt, UpdatedBy, UpdatedAt
        )
        VALUES (
            @SNo, @IssueNumber, @DateRaised, @TimeRaised, @RaisedSection, @SubSection,
            @RaisedPersonId, @RaisedPersonName, @TypeOfRequest, @Description, @EffectsOn,
            @ResponsibleSection, @FirstLevelInformedId, @FirstLevelInformedName,
            @ResponsibleSectionHeadId, @ResponsibleSectionHeadName, @PriorityCategory,
            @ExpectedTargetDate, @SubmissionStatus, @HandlerGivenTarget, @ActualTaskCompletionDate,
            @TaskCompletionStatusByHandler, @TaskCompletionStatusByPPC, @TaskCompletionPeriod,
            @UserTag, GETDATE(), @UserTag, GETDATE()
        );

        DECLARE @NewRecordId INT = SCOPE_IDENTITY();

        INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, Comment, CreatedBy)
        VALUES (@NewRecordId, @IssueNumber, 'CREATE', 'Issue record created: #' + @IssueNumber, @UserTag);

        SELECT
            @NewRecordId AS Id,
            @NewRecordId AS NewId,
            @IssueNumber AS IssueNumber,
            @SNo AS SNo,
            @UserTag AS CreatedBy,
            GETDATE() AS CreatedAt,
            @UserTag AS UpdatedBy,
            GETDATE() AS UpdatedAt;
    END;
END;
GO

-- --------------------------------------------------------------------
-- Stored Procedure: sp_GetMajorIssues
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.sp_GetMajorIssues', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetMajorIssues;
GO

CREATE PROCEDURE dbo.sp_GetMajorIssues
    @ViewType   VARCHAR(20),
    @EmployeeId VARCHAR(50) = '',
    @FromDate   DATE = NULL,
    @ToDate     DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @ViewType = 'ALL'
    BEGIN
        SELECT * FROM dbo.tbl_MajorIssues
        WHERE (@FromDate IS NULL OR DateRaised >= @FromDate)
          AND (@ToDate IS NULL OR DateRaised <= @ToDate)
        ORDER BY Id DESC;
    END
    ELSE IF @ViewType = 'HISTORY'
    BEGIN
        SELECT * FROM dbo.tbl_MajorIssues
        WHERE (
            @EmployeeId = 'ALL'
            OR RaisedPersonId = @EmployeeId
            OR CreatedBy LIKE '%' + @EmployeeId + '%'
            OR ResponsibleSectionHeadId LIKE '%' + @EmployeeId + '%'
            OR FirstLevelInformedId = @EmployeeId
        )
        AND (@FromDate IS NULL OR DateRaised >= @FromDate)
        AND (@ToDate IS NULL OR DateRaised <= @ToDate)
        ORDER BY Id DESC;
    END
    ELSE IF @ViewType = 'PPC'
    BEGIN
        SELECT * FROM dbo.tbl_MajorIssues
        WHERE ISNULL(TaskCompletionStatusByPPC, '') <> 'Closed'
          AND (@FromDate IS NULL OR DateRaised >= @FromDate)
          AND (@ToDate IS NULL OR DateRaised <= @ToDate)
        ORDER BY Id DESC;
    END;
END;
GO

-- --------------------------------------------------------------------
-- Handler Status Procedures (supports MajorIssues_id & IssueNumber)
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.sp_SaveIssueHandlerStatus', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_SaveIssueHandlerStatus;
GO

CREATE PROCEDURE dbo.sp_SaveIssueHandlerStatus
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50),
    @HandlerEmpId NVARCHAR(50),
    @HandlerName NVARCHAR(100),
    @Status NVARCHAR(50),
    @UserTag NVARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1 FROM dbo.tbl_IssueHandlerStatus
        WHERE ((@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
               OR (@MajorIssues_id IS NULL AND IssueNumber = @IssueNumber))
          AND HandlerEmpId = @HandlerEmpId
    )
    BEGIN
        DECLARE @OldStatus NVARCHAR(50);
        SELECT @OldStatus = Status FROM dbo.tbl_IssueHandlerStatus
        WHERE ((@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
               OR (@MajorIssues_id IS NULL AND IssueNumber = @IssueNumber))
          AND HandlerEmpId = @HandlerEmpId;

        UPDATE dbo.tbl_IssueHandlerStatus
        SET Status = @Status,
            HandlerName = @HandlerName,
            MajorIssues_id = ISNULL(@MajorIssues_id, MajorIssues_id),
            UpdatedAt = GETDATE()
        WHERE ((@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
               OR (@MajorIssues_id IS NULL AND IssueNumber = @IssueNumber))
          AND HandlerEmpId = @HandlerEmpId;

        IF ISNULL(@OldStatus, '') <> ISNULL(@Status, '')
        BEGIN
            INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, FieldName, OldValue, NewValue, Comment, CreatedBy, CreatedAt)
            VALUES (@MajorIssues_id, @IssueNumber, 'STATUS_CHANGE', 'Handler Status (' + @HandlerName + ')', @OldStatus, @Status, 'Handler Status (' + @HandlerName + '): From "' + ISNULL(@OldStatus, 'None') + '" To "' + @Status + '"', @UserTag, GETDATE());
        END;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.tbl_IssueHandlerStatus (MajorIssues_id, IssueNumber, HandlerEmpId, HandlerName, Status, CreatedAt, UpdatedAt)
        VALUES (@MajorIssues_id, @IssueNumber, @HandlerEmpId, @HandlerName, @Status, GETDATE(), GETDATE());

        INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, FieldName, NewValue, Comment, CreatedBy, CreatedAt)
        VALUES (@MajorIssues_id, @IssueNumber, 'STATUS_CHANGE', 'Handler Status (' + @HandlerName + ')', @Status, 'Handler Status (' + @HandlerName + '): From "None" To "' + @Status + '"', @UserTag, GETDATE());
    END;

    SELECT * FROM dbo.tbl_IssueHandlerStatus
    WHERE ((@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
           OR (@MajorIssues_id IS NULL AND IssueNumber = @IssueNumber));
END;
GO

IF OBJECT_ID('dbo.sp_GetIssueHandlerStatus', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetIssueHandlerStatus;
GO

CREATE PROCEDURE dbo.sp_GetIssueHandlerStatus
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT * FROM dbo.tbl_IssueHandlerStatus
    WHERE (@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
       OR (@MajorIssues_id IS NULL AND @IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber)
    ORDER BY Id ASC;
END;
GO

-- --------------------------------------------------------------------
-- Attachments Procedures (supports MajorIssues_id & IssueNumber)
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.sp_SaveIssueAttachment', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_SaveIssueAttachment;
GO

CREATE PROCEDURE dbo.sp_SaveIssueAttachment
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50),
    @FileName NVARCHAR(255),
    @FilePath NVARCHAR(500),
    @FileType NVARCHAR(50) = NULL,
    @FileSize INT = NULL,
    @CreatedBy NVARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.tbl_IssueAttachments (MajorIssues_id, IssueNumber, FileName, FilePath, FileType, FileSize, CreatedBy, CreatedAt)
    VALUES (@MajorIssues_id, @IssueNumber, @FileName, @FilePath, @FileType, @FileSize, @CreatedBy, GETDATE());

    DECLARE @NewAttachmentId INT = SCOPE_IDENTITY();

    INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, FieldName, NewValue, Comment, CreatedBy, CreatedAt)
    VALUES (@MajorIssues_id, @IssueNumber, 'ATTACHMENT', @FileName, @FilePath, 'Attached file: ' + @FileName, @CreatedBy, GETDATE());

    SELECT * FROM dbo.tbl_IssueAttachments WHERE Id = @NewAttachmentId;
END;
GO

IF OBJECT_ID('dbo.sp_GetIssueAttachments', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetIssueAttachments;
GO

CREATE PROCEDURE dbo.sp_GetIssueAttachments
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT * FROM dbo.tbl_IssueAttachments
    WHERE (@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
       OR (@MajorIssues_id IS NULL AND @IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber)
    ORDER BY Id DESC;
END;
GO

-- --------------------------------------------------------------------
-- Logs & Comments Procedures (supports MajorIssues_id & IssueNumber)
-- --------------------------------------------------------------------
IF OBJECT_ID('dbo.sp_SaveIssueLog', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_SaveIssueLog;
GO

CREATE PROCEDURE dbo.sp_SaveIssueLog
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50),
    @LogType NVARCHAR(50) = 'COMMENT',
    @Comment NVARCHAR(MAX),
    @CreatedBy NVARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, Comment, CreatedBy, CreatedAt)
    VALUES (@MajorIssues_id, @IssueNumber, @LogType, @Comment, @CreatedBy, GETDATE());

    SELECT SCOPE_IDENTITY() AS NewLogId;
END;
GO

IF OBJECT_ID('dbo.sp_GetIssueLogs', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetIssueLogs;
GO

CREATE PROCEDURE dbo.sp_GetIssueLogs
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT * FROM dbo.tbl_IssueLogs
    WHERE (@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
       OR (@MajorIssues_id IS NULL AND @IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber)
    ORDER BY Id DESC;
END;
GO

IF OBJECT_ID('dbo.sp_DeleteMajorIssue', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DeleteMajorIssue;
GO

CREATE PROCEDURE dbo.sp_DeleteMajorIssue
    @Id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DELETE FROM dbo.tbl_IssueAttachments
    WHERE ((@Id IS NOT NULL AND MajorIssues_id = @Id) OR (@IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber));

    DELETE FROM dbo.tbl_IssueLogs
    WHERE ((@Id IS NOT NULL AND MajorIssues_id = @Id) OR (@IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber));

    DELETE FROM dbo.tbl_IssueHandlerStatus
    WHERE ((@Id IS NOT NULL AND MajorIssues_id = @Id) OR (@IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber));

    DELETE FROM dbo.tbl_MajorIssues
    WHERE ((@Id IS NOT NULL AND Id = @Id) OR (@IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber));

    SELECT @@ROWCOUNT AS DeletedCount;
END;
GO

IF OBJECT_ID('dbo.sp_DeleteIssueAttachment', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DeleteIssueAttachment;
GO

CREATE PROCEDURE dbo.sp_DeleteIssueAttachment
    @AttachmentId INT,
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL,
    @UserTag NVARCHAR(100) = 'System'
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @FileName NVARCHAR(255);
    DECLARE @FilePath NVARCHAR(500);
    DECLARE @RecIssueNumber NVARCHAR(50);
    DECLARE @RecMajorIssues_id INT;

    SELECT 
        @FileName = FileName,
        @FilePath = FilePath,
        @RecIssueNumber = IssueNumber,
        @RecMajorIssues_id = MajorIssues_id
    FROM dbo.tbl_IssueAttachments
    WHERE Id = @AttachmentId
      AND ((@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
           OR (@IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber));

    IF @FileName IS NOT NULL
    BEGIN
        DELETE FROM dbo.tbl_IssueAttachments
        WHERE Id = @AttachmentId;

        INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, FieldName, NewValue, Comment, CreatedBy, CreatedAt)
        VALUES (
            ISNULL(@MajorIssues_id, @RecMajorIssues_id),
            ISNULL(@IssueNumber, @RecIssueNumber),
            'ATTACHMENT',
            @FileName,
            NULL,
            'Deleted attachment: ' + @FileName,
            @UserTag,
            GETDATE()
        );
    END;

    SELECT @@ROWCOUNT AS DeletedRows;
END;
GO
