ALTER PROCEDURE [dbo].[sp_SaveMajorIssue]
    @Payload XML
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Payload IS NULL OR @Payload.exist('/Issue') <> 1
        THROW 50001, N'Invalid issue XML payload.', 1;

    DECLARE @Id INT =
        CONVERT(INT, NULLIF(@Payload.value('string((/Issue/Id)[1])', 'NVARCHAR(20)'), N''));
    DECLARE @IssueNumber NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/IssueNumber)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @DateRaised DATE =
        CONVERT(DATE, NULLIF(@Payload.value('string((/Issue/DateRaised)[1])', 'NVARCHAR(30)'), N''), 23);
    DECLARE @TimeRaised TIME =
        CONVERT(TIME, NULLIF(@Payload.value('string((/Issue/TimeRaised)[1])', 'NVARCHAR(30)'), N''));
    DECLARE @RaisedSection NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/RaisedSection)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @SubSection NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/SubSection)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @RaisedPersonId NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/RaisedPersonId)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @RaisedPersonName NVARCHAR(100) =
        NULLIF(@Payload.value('string((/Issue/RaisedPersonName)[1])', 'NVARCHAR(100)'), N'');
    DECLARE @TypeOfRequest NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/TypeOfRequest)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @Description NVARCHAR(MAX) =
        NULLIF(@Payload.value('string((/Issue/Description)[1])', 'NVARCHAR(MAX)'), N'');
    DECLARE @EffectsOn NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/EffectsOn)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @ResponsibleSection NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/ResponsibleSection)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @FirstLevelInformedId NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/FirstLevelInformedId)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @FirstLevelInformedName NVARCHAR(100) =
        NULLIF(@Payload.value('string((/Issue/FirstLevelInformedName)[1])', 'NVARCHAR(100)'), N'');
    DECLARE @HasResponsibleHeadId BIT = @Payload.exist('/Issue/ResponsibleSectionHeadId');
    DECLARE @ResponsibleSectionHeadId NVARCHAR(MAX) =
        NULLIF(@Payload.value('string((/Issue/ResponsibleSectionHeadId)[1])', 'NVARCHAR(MAX)'), N'');
    DECLARE @ResponsibleSectionHeadName NVARCHAR(MAX) =
        NULLIF(@Payload.value('string((/Issue/ResponsibleSectionHeadName)[1])', 'NVARCHAR(MAX)'), N'');
    DECLARE @PriorityCategory NVARCHAR(100) =
        NULLIF(@Payload.value('string((/Issue/PriorityCategory)[1])', 'NVARCHAR(100)'), N'');
    DECLARE @ExpectedTargetDate DATE =
        CONVERT(DATE, NULLIF(@Payload.value('string((/Issue/ExpectedTargetDate)[1])', 'NVARCHAR(30)'), N''), 23);
    DECLARE @SubmissionStatus NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/SubmissionStatus)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @HandlerGivenTarget DATE =
        CONVERT(DATE, NULLIF(@Payload.value('string((/Issue/HandlerGivenTarget)[1])', 'NVARCHAR(30)'), N''), 23);
    DECLARE @ActualTaskCompletionDate DATE =
        CONVERT(DATE, NULLIF(@Payload.value('string((/Issue/ActualTaskCompletionDate)[1])', 'NVARCHAR(30)'), N''), 23);
    DECLARE @TaskCompletionStatusByHandler NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/TaskCompletionStatusByHandler)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @TaskCompletionStatusByPPC NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/TaskCompletionStatusByPPC)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @TaskCompletionPeriod NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/TaskCompletionPeriod)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @RaisedByStatusEmpId NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/RaisedByStatusEmpId)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @RaisedByStatusName NVARCHAR(100) =
        NULLIF(@Payload.value('string((/Issue/RaisedByStatusName)[1])', 'NVARCHAR(100)'), N'');
    DECLARE @TaskCompletionStatusByRaisedBy NVARCHAR(50) =
        NULLIF(@Payload.value('string((/Issue/TaskCompletionStatusByRaisedBy)[1])', 'NVARCHAR(50)'), N'');
    DECLARE @HandlerSequenceMode NVARCHAR(20) =
        NULLIF(@Payload.value('string((/Issue/HandlerSequenceMode)[1])', 'NVARCHAR(20)'), N'');
    DECLARE @UserTag NVARCHAR(100) =
        NULLIF(@Payload.value('string((/Issue/UserTag)[1])', 'NVARCHAR(100)'), N'');

    DECLARE @ResultId INT;
    DECLARE @LogUser NVARCHAR(100) = COALESCE(@UserTag, N'System');
    DECLARE @UpdateTime DATETIME = GETDATE();
    DECLARE @NowIST DATETIMEOFFSET(0) =
        CONVERT(DATETIMEOFFSET(0), SYSDATETIMEOFFSET() AT TIME ZONE 'India Standard Time');
    DECLARE @SubmissionStatusKey NVARCHAR(50) =
        UPPER(LTRIM(RTRIM(ISNULL(@SubmissionStatus, N''))));
    DECLARE @NewPpcSubmittedAt DATETIMEOFFSET(0) =
        CASE WHEN @SubmissionStatusKey = N'SUBMITTED' THEN @NowIST ELSE NULL END;

    IF @ExpectedTargetDate IS NOT NULL AND @ActualTaskCompletionDate IS NOT NULL
    BEGIN
        SET @TaskCompletionPeriod =
            CAST(DATEDIFF(DAY, @ExpectedTargetDate, @ActualTaskCompletionDate) AS NVARCHAR(20)) + N' days';
    END;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF @IssueNumber IS NOT NULL
           AND EXISTS (
                SELECT 1
                FROM dbo.tbl_MajorIssues
                WHERE IssueNumber = @IssueNumber
                  AND (@Id IS NULL OR Id <> @Id)
           )
            THROW 50002, N'Issue number already exists.', 1;

        IF @Id IS NOT NULL
           AND @Id > 0
           AND EXISTS (SELECT 1 FROM dbo.tbl_MajorIssues WHERE Id = @Id)
        BEGIN
            DECLARE @OldSubmissionStatus NVARCHAR(50);
            DECLARE @OldIssueNumber NVARCHAR(50);

            SELECT
                @OldSubmissionStatus = SubmissionStatus,
                @OldIssueNumber = IssueNumber
            FROM dbo.tbl_MajorIssues
            WHERE Id = @Id;

            DECLARE @FieldChanges TABLE (
                FieldName NVARCHAR(100),
                OldValue NVARCHAR(MAX),
                NewValue NVARCHAR(MAX)
            );

            INSERT INTO @FieldChanges (FieldName, OldValue, NewValue)
            SELECT V.FieldName, V.OldValue, V.NewValue
            FROM dbo.tbl_MajorIssues AS M
            CROSS APPLY (VALUES
                (N'Issue Number', CONVERT(NVARCHAR(MAX), M.IssueNumber), CONVERT(NVARCHAR(MAX), @IssueNumber)),
                (N'Date Raised', CONVERT(NVARCHAR(MAX), M.DateRaised, 23), CONVERT(NVARCHAR(MAX), @DateRaised, 23)),
                (N'Time Raised', CONVERT(NVARCHAR(MAX), M.TimeRaised, 114), CONVERT(NVARCHAR(MAX), @TimeRaised, 114)),
                (N'Raised Section', CONVERT(NVARCHAR(MAX), M.RaisedSection), CONVERT(NVARCHAR(MAX), @RaisedSection)),
                (N'Sub Section', CONVERT(NVARCHAR(MAX), M.SubSection), CONVERT(NVARCHAR(MAX), @SubSection)),
                (N'Raised Person ID', CONVERT(NVARCHAR(MAX), M.RaisedPersonId), CONVERT(NVARCHAR(MAX), @RaisedPersonId)),
                (N'Raised Person Name', CONVERT(NVARCHAR(MAX), M.RaisedPersonName), CONVERT(NVARCHAR(MAX), @RaisedPersonName)),
                (N'Type Of Request', CONVERT(NVARCHAR(MAX), M.TypeOfRequest), CONVERT(NVARCHAR(MAX), @TypeOfRequest)),
                (N'Description', CONVERT(NVARCHAR(MAX), M.Description), CONVERT(NVARCHAR(MAX), @Description)),
                (N'Effects On', CONVERT(NVARCHAR(MAX), M.EffectsOn), CONVERT(NVARCHAR(MAX), @EffectsOn)),
                (N'Responsible Section', CONVERT(NVARCHAR(MAX), M.ResponsibleSection), CONVERT(NVARCHAR(MAX), @ResponsibleSection)),
                (N'First Level Informed ID', CONVERT(NVARCHAR(MAX), M.FirstLevelInformedId), CONVERT(NVARCHAR(MAX), @FirstLevelInformedId)),
                (N'First Level Informed Name', CONVERT(NVARCHAR(MAX), M.FirstLevelInformedName), CONVERT(NVARCHAR(MAX), @FirstLevelInformedName)),
                (N'Responsible Section Head ID', CONVERT(NVARCHAR(MAX), M.ResponsibleSectionHeadId), CASE WHEN @HasResponsibleHeadId = 1 THEN COALESCE(CONVERT(NVARCHAR(MAX), @ResponsibleSectionHeadId), N'') ELSE NULL END),
                (N'Responsible Section Head Name', CONVERT(NVARCHAR(MAX), M.ResponsibleSectionHeadName), CASE WHEN @HasResponsibleHeadId = 1 THEN COALESCE(CONVERT(NVARCHAR(MAX), @ResponsibleSectionHeadName), N'') ELSE NULL END),
                (N'Handler Sequence Mode', CONVERT(NVARCHAR(MAX), M.HandlerSequenceMode), CONVERT(NVARCHAR(MAX), @HandlerSequenceMode)),
                (N'Priority Category', CONVERT(NVARCHAR(MAX), M.PriorityCategory), CONVERT(NVARCHAR(MAX), @PriorityCategory)),
                (N'Expected Target Date', CONVERT(NVARCHAR(MAX), M.ExpectedTargetDate, 23), CONVERT(NVARCHAR(MAX), @ExpectedTargetDate, 23)),
                (N'Submission Status', CONVERT(NVARCHAR(MAX), M.SubmissionStatus), CONVERT(NVARCHAR(MAX), @SubmissionStatus)),
                (N'Handler Target Date', CONVERT(NVARCHAR(MAX), M.HandlerGivenTarget, 23), CONVERT(NVARCHAR(MAX), @HandlerGivenTarget, 23)),
                (N'Actual Completion Date', CONVERT(NVARCHAR(MAX), M.ActualTaskCompletionDate, 23), CONVERT(NVARCHAR(MAX), @ActualTaskCompletionDate, 23)),
                (N'Handler Completion Status', CONVERT(NVARCHAR(MAX), M.TaskCompletionStatusByHandler), CONVERT(NVARCHAR(MAX), @TaskCompletionStatusByHandler)),
                (N'PPC Completion Status', CONVERT(NVARCHAR(MAX), M.TaskCompletionStatusByPPC), CONVERT(NVARCHAR(MAX), @TaskCompletionStatusByPPC)),
                (N'Raised By Completion Status', CONVERT(NVARCHAR(MAX), M.TaskCompletionStatusByRaisedBy), CONVERT(NVARCHAR(MAX), @TaskCompletionStatusByRaisedBy)),
                (N'Task Completion Period', CONVERT(NVARCHAR(MAX), M.TaskCompletionPeriod), CONVERT(NVARCHAR(MAX), @TaskCompletionPeriod)),
                (
                    N'PPC Submitted At',
                    CONVERT(NVARCHAR(MAX), M.PpcSubmittedAt, 127),
                    CASE
                        WHEN M.PpcSubmittedAt IS NULL
                         AND @SubmissionStatusKey = N'SUBMITTED'
                         AND UPPER(ISNULL(M.SubmissionStatus, N'')) <> N'SUBMITTED'
                        THEN CONVERT(NVARCHAR(MAX), @NowIST, 127)
                    END
                ),
                (N'Updated By', CONVERT(NVARCHAR(MAX), M.UpdatedBy), CONVERT(NVARCHAR(MAX), @LogUser)),
                (N'Updated At', CONVERT(NVARCHAR(MAX), M.UpdatedAt, 126), CONVERT(NVARCHAR(MAX), @UpdateTime, 126))
            ) AS V(FieldName, OldValue, NewValue)
            WHERE M.Id = @Id
              AND V.NewValue IS NOT NULL
              AND ISNULL(V.OldValue, N'') <> V.NewValue;

            DECLARE @Changes NVARCHAR(MAX);

            SELECT @Changes = (
                SELECT CONCAT(
                    FieldName,
                    N': From "',
                    COALESCE(NULLIF(OldValue, N''), N'None'),
                    N'" To "',
                    COALESCE(NULLIF(NewValue, N''), N'None'),
                    N'"',
                    CHAR(10)
                )
                FROM @FieldChanges
                ORDER BY FieldName
                FOR XML PATH(''), TYPE
            ).value('.', 'NVARCHAR(MAX)');

            UPDATE dbo.tbl_MajorIssues
            SET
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
                ResponsibleSectionHeadId = CASE WHEN @HasResponsibleHeadId = 1 THEN @ResponsibleSectionHeadId ELSE ResponsibleSectionHeadId END,
                ResponsibleSectionHeadName = CASE WHEN @HasResponsibleHeadId = 1 THEN @ResponsibleSectionHeadName ELSE ResponsibleSectionHeadName END,
                HandlerSequenceMode = COALESCE(@HandlerSequenceMode, HandlerSequenceMode, N'Individual'),
                PriorityCategory = COALESCE(@PriorityCategory, PriorityCategory),
                ExpectedTargetDate = COALESCE(@ExpectedTargetDate, ExpectedTargetDate),
                SubmissionStatus = COALESCE(@SubmissionStatus, SubmissionStatus),
                HandlerGivenTarget = COALESCE(@HandlerGivenTarget, HandlerGivenTarget),
                ActualTaskCompletionDate = COALESCE(@ActualTaskCompletionDate, ActualTaskCompletionDate),
                TaskCompletionStatusByHandler = COALESCE(@TaskCompletionStatusByHandler, TaskCompletionStatusByHandler),
                TaskCompletionStatusByPPC = COALESCE(@TaskCompletionStatusByPPC, TaskCompletionStatusByPPC),
                TaskCompletionPeriod = COALESCE(@TaskCompletionPeriod, TaskCompletionPeriod),
                RaisedByStatusEmpId = COALESCE(@RaisedByStatusEmpId, RaisedByStatusEmpId),
                RaisedByStatusName = COALESCE(@RaisedByStatusName, RaisedByStatusName),
                TaskCompletionStatusByRaisedBy = COALESCE(@TaskCompletionStatusByRaisedBy, TaskCompletionStatusByRaisedBy),
                PpcSubmittedAt = CASE
                    WHEN PpcSubmittedAt IS NULL
                     AND @SubmissionStatusKey = N'SUBMITTED'
                     AND UPPER(ISNULL(@OldSubmissionStatus, N'')) <> N'SUBMITTED'
                    THEN @NowIST
                    ELSE PpcSubmittedAt
                END,
                UpdatedBy = @LogUser,
                UpdatedAt = @UpdateTime
            WHERE Id = @Id;

            IF ISNULL(LTRIM(RTRIM(@Changes)), N'') <> N''
            BEGIN
                INSERT INTO dbo.tbl_IssueLogs
                    (MajorIssues_id, IssueNumber, LogType, FieldName, OldValue, NewValue, Comment, CreatedBy)
                VALUES
                    (@Id, COALESCE(@IssueNumber, @OldIssueNumber), N'FIELD_CHANGE',
                     N'Issue Updates', NULL, NULL, LTRIM(RTRIM(@Changes)), @LogUser);
            END

            SET @ResultId = @Id;
        END
        ELSE
        BEGIN
            DECLARE @DatePrefix NVARCHAR(6) =
                CONVERT(NVARCHAR(6), @DateRaised, 12);
            DECLARE @SNo INT =
                TRY_CONVERT(INT, SUBSTRING(@IssueNumber, 7, 44));
            DECLARE @NextSNo INT;

            IF @DateRaised IS NULL
               OR @IssueNumber IS NULL
               OR LEN(@IssueNumber) < 9
               OR LEFT(@IssueNumber, 6) <> @DatePrefix
               OR @SNo IS NULL
               OR @SNo < 1
                THROW 50003, N'Invalid generated issue number.', 1;

            SELECT @NextSNo =
                ISNULL(MAX(TRY_CONVERT(INT, SUBSTRING(IssueNumber, 7, 44))), 0) + 1
            FROM dbo.tbl_MajorIssues
            WHERE IssueNumber LIKE LEFT(@DatePrefix, 4) + N'%';

            IF @SNo <> @NextSNo
                THROW 50004, N'Issue number is no longer current.', 1;

            INSERT INTO dbo.tbl_MajorIssues (
                SNo,
                IssueNumber,
                DateRaised,
                TimeRaised,
                RaisedSection,
                SubSection,
                RaisedPersonId,
                RaisedPersonName,
                TypeOfRequest,
                Description,
                EffectsOn,
                ResponsibleSection,
                FirstLevelInformedId,
                FirstLevelInformedName,
                ResponsibleSectionHeadId,
                ResponsibleSectionHeadName,
                HandlerSequenceMode,
                PriorityCategory,
                ExpectedTargetDate,
                SubmissionStatus,
                HandlerGivenTarget,
                ActualTaskCompletionDate,
                TaskCompletionStatusByHandler,
                TaskCompletionStatusByPPC,
                TaskCompletionPeriod,
                RaisedByStatusEmpId,
                RaisedByStatusName,
                TaskCompletionStatusByRaisedBy,
                PpcSubmittedAt,
                CreatedBy,
                CreatedAt,
                UpdatedBy,
                UpdatedAt
            )
            VALUES (
                @SNo,
                @IssueNumber,
                @DateRaised,
                @TimeRaised,
                @RaisedSection,
                @SubSection,
                @RaisedPersonId,
                @RaisedPersonName,
                @TypeOfRequest,
                @Description,
                @EffectsOn,
                @ResponsibleSection,
                @FirstLevelInformedId,
                @FirstLevelInformedName,
                @ResponsibleSectionHeadId,
                @ResponsibleSectionHeadName,
                COALESCE(@HandlerSequenceMode, N'Individual'),
                @PriorityCategory,
                @ExpectedTargetDate,
                @SubmissionStatus,
                @HandlerGivenTarget,
                @ActualTaskCompletionDate,
                @TaskCompletionStatusByHandler,
                @TaskCompletionStatusByPPC,
                @TaskCompletionPeriod,
                @RaisedByStatusEmpId,
                @RaisedByStatusName,
                @TaskCompletionStatusByRaisedBy,
                @NewPpcSubmittedAt,
                @LogUser,
                @UpdateTime,
                @LogUser,
                @UpdateTime
            );

            SET @ResultId = CONVERT(INT, SCOPE_IDENTITY());

            DECLARE @CreateDetails NVARCHAR(MAX);

            SELECT @CreateDetails = CONCAT(
                CHAR(10), N'Id: "', COALESCE(CONVERT(NVARCHAR(MAX), M.Id), N'None'), N'"',
                CHAR(10), N'SNo: "', COALESCE(CONVERT(NVARCHAR(MAX), M.SNo), N'None'), N'"',
                CHAR(10), N'Issue Number: "', COALESCE(M.IssueNumber, N'None'), N'"',
                CHAR(10), N'Date Raised: "', COALESCE(CONVERT(NVARCHAR(MAX), M.DateRaised, 23), N'None'), N'"',
                CHAR(10), N'Time Raised: "', COALESCE(CONVERT(NVARCHAR(MAX), M.TimeRaised), N'None'), N'"',
                CHAR(10), N'Raised Section: "', COALESCE(M.RaisedSection, N'None'), N'"',
                CHAR(10), N'Sub Section: "', COALESCE(M.SubSection, N'None'), N'"',
                CHAR(10), N'Raised Person ID: "', COALESCE(M.RaisedPersonId, N'None'), N'"',
                CHAR(10), N'Raised Person Name: "', COALESCE(M.RaisedPersonName, N'None'), N'"',
                CHAR(10), N'Type Of Request: "', COALESCE(M.TypeOfRequest, N'None'), N'"',
                CHAR(10), N'Description: "', COALESCE(M.Description, N'None'), N'"',
                CHAR(10), N'Effects On: "', COALESCE(M.EffectsOn, N'None'), N'"',
                CHAR(10), N'Responsible Section: "', COALESCE(M.ResponsibleSection, N'None'), N'"',
                CHAR(10), N'First Level Informed ID: "', COALESCE(M.FirstLevelInformedId, N'None'), N'"',
                CHAR(10), N'First Level Informed Name: "', COALESCE(M.FirstLevelInformedName, N'None'), N'"',
                CHAR(10), N'Responsible Section Head ID: "', COALESCE(M.ResponsibleSectionHeadId, N'None'), N'"',
                CHAR(10), N'Responsible Section Head Name: "', COALESCE(M.ResponsibleSectionHeadName, N'None'), N'"',
                CHAR(10), N'Handler Sequence Mode: "', COALESCE(M.HandlerSequenceMode, N'None'), N'"',
                CHAR(10), N'Priority Category: "', COALESCE(M.PriorityCategory, N'None'), N'"',
                CHAR(10), N'Expected Target Date: "', COALESCE(CONVERT(NVARCHAR(MAX), M.ExpectedTargetDate, 23), N'None'), N'"',
                CHAR(10), N'Submission Status: "', COALESCE(M.SubmissionStatus, N'None'), N'"',
                CHAR(10), N'PPC Submitted At: "', COALESCE(CONVERT(NVARCHAR(MAX), M.PpcSubmittedAt, 127), N'None'), N'"',
                CHAR(10), N'Handler Given Target: "', COALESCE(CONVERT(NVARCHAR(MAX), M.HandlerGivenTarget, 23), N'None'), N'"',
                CHAR(10), N'Actual Completion Date: "', COALESCE(CONVERT(NVARCHAR(MAX), M.ActualTaskCompletionDate, 23), N'None'), N'"',
                CHAR(10), N'Task Status By Handler: "', COALESCE(M.TaskCompletionStatusByHandler, N'None'), N'"',
                CHAR(10), N'Task Status By PPC: "', COALESCE(M.TaskCompletionStatusByPPC, N'None'), N'"',
                CHAR(10), N'Raised By Completion Status: "', COALESCE(M.TaskCompletionStatusByRaisedBy, N'None'), N'"',
                CHAR(10), N'Task Completion Period: "', COALESCE(M.TaskCompletionPeriod, N'None'), N'"',
                CHAR(10), N'Created By: "', COALESCE(M.CreatedBy, N'None'), N'"',
                CHAR(10), N'Created At: "', COALESCE(CONVERT(NVARCHAR(MAX), M.CreatedAt, 126), N'None'), N'"',
                CHAR(10), N'Updated By: "', COALESCE(M.UpdatedBy, N'None'), N'"',
                CHAR(10), N'Updated At: "', COALESCE(CONVERT(NVARCHAR(MAX), M.UpdatedAt, 126), N'None'), N'"'
            )
            FROM dbo.tbl_MajorIssues AS M
            WHERE M.Id = @ResultId;

            INSERT INTO dbo.tbl_IssueLogs
                (MajorIssues_id, IssueNumber, LogType, Comment, CreatedBy)
            VALUES
                (@ResultId, @IssueNumber, N'CREATE',
                 N'Issue record created: #' + @IssueNumber + @CreateDetails, @LogUser);
        END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;

    SELECT
        Id,
        Id AS NewId,
        IssueNumber,
        SNo,
        CreatedBy,
        CreatedAt,
        UpdatedBy,
        UpdatedAt,
        PpcSubmittedAt
    FROM dbo.tbl_MajorIssues
    WHERE Id = @ResultId;
END;
GO

ALTER PROCEDURE [dbo].[sp_SaveIssueHandlerStatus]
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50),
    @HandlerEmpId NVARCHAR(50),
    @HandlerName NVARCHAR(100),
    @Status NVARCHAR(50),
    @UserTag NVARCHAR(100),
    @HandlerOrder INT = NULL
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
            HandlerOrder = ISNULL(@HandlerOrder, HandlerOrder),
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
        DECLARE @NextOrder INT = @HandlerOrder;
        IF @NextOrder IS NULL
        BEGIN
            SELECT @NextOrder = ISNULL(MAX(HandlerOrder), 0) + 1
            FROM dbo.tbl_IssueHandlerStatus
            WHERE ((@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
                   OR (@MajorIssues_id IS NULL AND IssueNumber = @IssueNumber));
        END;

        INSERT INTO dbo.tbl_IssueHandlerStatus (MajorIssues_id, IssueNumber, HandlerEmpId, HandlerName, Status, HandlerOrder, CreatedAt, UpdatedAt)
        VALUES (@MajorIssues_id, @IssueNumber, @HandlerEmpId, @HandlerName, @Status, @NextOrder, GETDATE(), GETDATE());

        INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, FieldName, NewValue, Comment, CreatedBy, CreatedAt)
        VALUES (@MajorIssues_id, @IssueNumber, 'STATUS_CHANGE', 'Handler Status (' + @HandlerName + ')', @Status, 'Handler Status (' + @HandlerName + '): From "None" To "' + @Status + '"', @UserTag, GETDATE());
    END;

    SELECT
        Id,
        MajorIssues_id,
        IssueNumber,
        HandlerEmpId,
        HandlerName,
        Status,
        HandlerOrder,
        CreatedAt,
        UpdatedAt
    FROM dbo.tbl_IssueHandlerStatus
    WHERE ((@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
           OR (@MajorIssues_id IS NULL AND IssueNumber = @IssueNumber))
    ORDER BY CASE WHEN HandlerOrder IS NULL THEN 1 ELSE 0 END ASC, HandlerOrder ASC, Id ASC;
END;
GO

ALTER PROCEDURE [dbo].[sp_GetIssueHandlerStatus]
    @MajorIssues_id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        Id,
        MajorIssues_id,
        IssueNumber,
        HandlerEmpId,
        HandlerName,
        Status,
        HandlerOrder,
        CreatedAt,
        UpdatedAt
    FROM dbo.tbl_IssueHandlerStatus
    WHERE (@MajorIssues_id IS NOT NULL AND MajorIssues_id = @MajorIssues_id)
       OR (@IssueNumber IS NOT NULL AND IssueNumber = @IssueNumber)
    ORDER BY CASE WHEN HandlerOrder IS NULL THEN 1 ELSE 0 END ASC, HandlerOrder ASC, Id ASC;
END;
GO

ALTER PROCEDURE [dbo].[sp_GetMajorIssues]
    @ViewType   VARCHAR(20),
    @EmployeeId VARCHAR(50) = '',
    @FromDate   DATE = NULL,
    @ToDate     DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @ViewType = UPPER(LTRIM(RTRIM(ISNULL(@ViewType, ''))));
    SET @EmployeeId = LTRIM(RTRIM(ISNULL(@EmployeeId, '')));

    IF @ViewType NOT IN ('ALL', 'HISTORY', 'PPC')
    BEGIN
        THROW 50001, N'Invalid view type.', 1;
    END;

    SELECT
        M.*,
        CASE
            WHEN @EmployeeId <> ''
             AND UPPER(LTRIM(RTRIM(ISNULL(M.RaisedPersonId, '')))) = UPPER(@EmployeeId)
                THEN CAST(1 AS BIT)
            ELSE CAST(0 AS BIT)
        END AS IsRaisedByYou,
        CASE
            WHEN @EmployeeId <> ''
             AND EXISTS (
                SELECT 1
                FROM STRING_SPLIT(ISNULL(M.ResponsibleSectionHeadId, ''), ',') AS Assigned
                WHERE UPPER(LTRIM(RTRIM(Assigned.value))) = UPPER(@EmployeeId)
             )
                THEN CAST(1 AS BIT)
            ELSE CAST(0 AS BIT)
        END AS IsResponsibleSectionHeadForYou,
        A.Id AS FormAttachmentId,
        A.FileName AS FormAttachmentName,
        A.FilePath AS FormAttachmentPath,
        LTRIM(RTRIM(AssignedHead.value)) AS AssignedHandlerEmpId,
        COALESCE(
            NULLIF(LTRIM(RTRIM(H.HandlerName)), N''),
            LTRIM(RTRIM(AssignedHead.value))
        ) AS AssignedHandlerName,
        COALESCE(NULLIF(LTRIM(RTRIM(H.Status)), N''), N'Open') AS AssignedHandlerStatus,
        H.HandlerOrder AS AssignedHandlerOrder
    FROM dbo.tbl_MajorIssues AS M
    LEFT JOIN dbo.tbl_IssueAttachments AS A
        ON A.MajorIssues_id = M.Id
       AND A.[Tab] = N'FORM'
    OUTER APPLY (
        SELECT value
        FROM STRING_SPLIT(ISNULL(M.ResponsibleSectionHeadId, ''), ',')
        WHERE LTRIM(RTRIM(value)) <> ''
    ) AS AssignedHead
    LEFT JOIN dbo.tbl_IssueHandlerStatus AS H
        ON (H.MajorIssues_id = M.Id OR (H.MajorIssues_id IS NULL AND H.IssueNumber = M.IssueNumber))
       AND UPPER(LTRIM(RTRIM(H.HandlerEmpId))) = UPPER(LTRIM(RTRIM(AssignedHead.value)))
    WHERE (@FromDate IS NULL OR M.DateRaised >= @FromDate)
      AND (@ToDate IS NULL OR M.DateRaised < DATEADD(DAY, 1, @ToDate))
      AND (
          @ViewType <> 'HISTORY'
          OR @EmployeeId = 'ALL'
          OR UPPER(LTRIM(RTRIM(M.RaisedPersonId))) = UPPER(@EmployeeId)
          OR EXISTS (
              SELECT 1
              FROM STRING_SPLIT(ISNULL(M.ResponsibleSectionHeadId, ''), ',') AS Assigned
              WHERE UPPER(LTRIM(RTRIM(Assigned.value))) = UPPER(@EmployeeId)
          )
      )
      AND (
          @ViewType <> 'PPC'
          OR (
              UPPER(LTRIM(RTRIM(ISNULL(M.TaskCompletionStatusByPPC, '')))) <> 'CLOSED'
              AND UPPER(LTRIM(RTRIM(ISNULL(M.SubmissionStatus, '')))) NOT IN ('SOLVED', 'TERMINATED')
          )
      )
      AND (
          @ViewType = 'PPC'
          OR @ViewType = 'ALL'
          OR (
              UPPER(LTRIM(RTRIM(ISNULL(M.SubmissionStatus, '')))) NOT IN ('SOLVED', 'TERMINATED')
              AND (
                  UPPER(LTRIM(RTRIM(ISNULL(M.TaskCompletionStatusByRaisedBy, '')))) <> 'CLOSED'
                  OR UPPER(LTRIM(RTRIM(ISNULL(M.TaskCompletionStatusByPPC, '')))) <> 'CLOSED'
                  OR EXISTS (
                      SELECT 1
                      FROM STRING_SPLIT(ISNULL(M.ResponsibleSectionHeadId, ''), ',') AS Assigned
                      WHERE LTRIM(RTRIM(Assigned.value)) <> ''
                        AND NOT EXISTS (
                            SELECT 1
                            FROM dbo.tbl_IssueHandlerStatus AS H
                            WHERE (H.MajorIssues_id = M.Id OR (H.MajorIssues_id IS NULL AND H.IssueNumber = M.IssueNumber))
                              AND UPPER(LTRIM(RTRIM(H.HandlerEmpId))) = UPPER(LTRIM(RTRIM(Assigned.value)))
                              AND UPPER(LTRIM(RTRIM(ISNULL(H.Status, '')))) = 'CLOSED'
                        )
                  )
              )
          )
      )
    ORDER BY M.Id DESC, CASE WHEN H.HandlerOrder IS NULL THEN 1 ELSE 0 END ASC, H.HandlerOrder ASC, H.Id ASC, A.Id DESC;
END;
GO

ALTER PROCEDURE [dbo].[sp_GetIssueDashboard]
    @FromDate   DATE = NULL,
    @ToDate     DATE = NULL,
    @Department NVARCHAR(100) = NULL,
    @Category   NVARCHAR(100) = NULL,
    @Priority   NVARCHAR(100) = NULL,
    @Status     NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Today DATE = CONVERT(DATE, SYSDATETIMEOFFSET() AT TIME ZONE 'India Standard Time');
    SET @FromDate = COALESCE(@FromDate, DATEFROMPARTS(YEAR(@Today), MONTH(@Today), 1));
    SET @ToDate = COALESCE(@ToDate, EOMONTH(@Today));
    DECLARE @TrendEndMonth DATE = DATEFROMPARTS(YEAR(@ToDate), MONTH(@ToDate), 1);
    DECLARE @TrendStart DATE = DATEADD(MONTH, -5, @TrendEndMonth);

    SET @Department = NULLIF(LTRIM(RTRIM(@Department)), N'');
    SET @Category = NULLIF(LTRIM(RTRIM(@Category)), N'');
    SET @Priority = NULLIF(LTRIM(RTRIM(@Priority)), N'');
    SET @Status = NULLIF(LTRIM(RTRIM(@Status)), N'');

    SELECT
        CONVERT(BIGINT, M.Id) AS IssueId,
        CONVERT(NVARCHAR(100), M.IssueNumber) AS IssueNumber,
        CONVERT(NVARCHAR(MAX), M.Description) AS Title,
        CONVERT(NVARCHAR(200), COALESCE(
            NULLIF(LTRIM(RTRIM(M.ResponsibleSection)), N''),
            NULLIF(LTRIM(RTRIM(M.RaisedSection)), N''),
            N'Unassigned'
        )) AS Department,
        CONVERT(NVARCHAR(200), COALESCE(
            NULLIF(LTRIM(RTRIM(M.TypeOfRequest)), N''),
            N'Uncategorized'
        )) AS Category,
        CONVERT(NVARCHAR(100), COALESCE(
            NULLIF(LTRIM(RTRIM(M.PriorityCategory)), N''),
            N'Unassigned'
        )) AS Priority,
        CONVERT(NVARCHAR(500), COALESCE(
            NULLIF(LTRIM(RTRIM(M.ResponsibleSectionHeadName)), N''),
            NULLIF(LTRIM(RTRIM(M.ResponsibleSectionHeadId)), N''),
            N'Unassigned'
        )) AS AssignedTo,
        CONVERT(DATE, M.DateRaised) AS RaisedDate,
        CONVERT(DATE, M.ExpectedTargetDate) AS ExpectedTargetDate,
        CASE
            WHEN HandlerFacts.IsClosed = 1 THEN N'Closed'
            WHEN CONVERT(DATE, M.ExpectedTargetDate) < @Today THEN N'Overdue'
            WHEN HandlerFacts.IsInProgress = 1 THEN N'In Progress'
            ELSE N'Pending'
        END AS IssueStatus
    INTO #ClassifiedIssues
    FROM dbo.tbl_MajorIssues AS M
    OUTER APPLY (
        SELECT
            CASE
                WHEN UPPER(LTRIM(RTRIM(ISNULL(M.SubmissionStatus, '')))) IN ('SOLVED', 'TERMINATED')
                  OR (
                      UPPER(LTRIM(RTRIM(ISNULL(M.TaskCompletionStatusByPPC, '')))) = 'CLOSED'
                      AND UPPER(LTRIM(RTRIM(ISNULL(M.TaskCompletionStatusByRaisedBy, '')))) = 'CLOSED'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM STRING_SPLIT(ISNULL(M.ResponsibleSectionHeadId, ''), ',') AS Assigned
                          WHERE LTRIM(RTRIM(Assigned.value)) <> ''
                            AND NOT EXISTS (
                                SELECT 1
                                FROM dbo.tbl_IssueHandlerStatus AS H
                                WHERE (
                                    H.MajorIssues_id = M.Id
                                    OR (H.MajorIssues_id IS NULL AND H.IssueNumber = M.IssueNumber)
                                )
                                  AND UPPER(LTRIM(RTRIM(H.HandlerEmpId))) = UPPER(LTRIM(RTRIM(Assigned.value)))
                                  AND UPPER(LTRIM(RTRIM(ISNULL(H.Status, '')))) = 'CLOSED'
                            )
                      )
                  )
                    THEN 1
                ELSE 0
            END AS IsClosed,
            CASE
                WHEN UPPER(LTRIM(RTRIM(ISNULL(M.SubmissionStatus, '')))) = 'SUBMITTED'
                  OR UPPER(LTRIM(RTRIM(ISNULL(M.TaskCompletionStatusByHandler, ''))))
                        IN ('IN PROGRESS', 'IN-PROGRESS', 'WORKING', 'STARTED')
                  OR EXISTS (
                    SELECT 1
                    FROM STRING_SPLIT(ISNULL(M.ResponsibleSectionHeadId, ''), ',') AS Assigned
                    INNER JOIN dbo.tbl_IssueHandlerStatus AS H
                        ON (
                            H.MajorIssues_id = M.Id
                            OR (H.MajorIssues_id IS NULL AND H.IssueNumber = M.IssueNumber)
                        )
                       AND UPPER(LTRIM(RTRIM(H.HandlerEmpId))) = UPPER(LTRIM(RTRIM(Assigned.value)))
                    WHERE LTRIM(RTRIM(Assigned.value)) <> ''
                      AND UPPER(LTRIM(RTRIM(ISNULL(H.Status, ''))))
                            IN ('IN PROGRESS', 'IN-PROGRESS', 'WORKING', 'STARTED')
                  )
                    THEN 1
                ELSE 0
            END AS IsInProgress
    ) AS HandlerFacts;

    SELECT *
    INTO #FilteredIssues
    FROM #ClassifiedIssues
    WHERE RaisedDate >= @FromDate
      AND RaisedDate < DATEADD(DAY, 1, @ToDate)
      AND (@Department IS NULL OR Department = @Department)
      AND (@Category IS NULL OR Category = @Category)
      AND (@Priority IS NULL OR Priority = @Priority)
      AND (@Status IS NULL OR IssueStatus = @Status);

    CREATE TABLE #DashboardOutput (
        Section           NVARCHAR(24) NOT NULL,
        Label             NVARCHAR(200) NOT NULL,
        Value             BIGINT NULL,
        SecondaryValue    BIGINT NULL,
        IssueId           BIGINT NULL,
        IssueNumber       NVARCHAR(100) NULL,
        Title             NVARCHAR(MAX) NULL,
        Department        NVARCHAR(200) NULL,
        Category          NVARCHAR(200) NULL,
        Priority          NVARCHAR(100) NULL,
        Status            NVARCHAR(50) NULL,
        AssignedTo        NVARCHAR(500) NULL,
        RaisedDate        DATE NULL,
        ExpectedTargetDate DATE NULL,
        OpenDays          INT NULL,
        RowOrder          INT NOT NULL
    );

    INSERT INTO #DashboardOutput (Section, Label, Value, RowOrder)
    SELECT N'SUMMARY', N'Total Issues', COUNT_BIG(*), 1
    FROM #FilteredIssues;

    INSERT INTO #DashboardOutput (Section, Label, Value, RowOrder)
    SELECT N'STATUS', StatusList.Status, COUNT_BIG(Issue.IssueId), 2
    FROM (VALUES
        (N'Closed'),
        (N'In Progress'),
        (N'Pending'),
        (N'Overdue')
    ) AS StatusList(Status)
    LEFT JOIN #FilteredIssues AS Issue
        ON Issue.IssueStatus = StatusList.Status
    GROUP BY StatusList.Status;

    ;WITH MonthList AS (
        SELECT DATEADD(MONTH, MonthOffset.Value, @TrendStart) AS MonthStart
        FROM (VALUES (0), (1), (2), (3), (4), (5)) AS MonthOffset(Value)
    )
    INSERT INTO #DashboardOutput (Section, Label, Value, SecondaryValue, RowOrder)
    SELECT
        N'TREND',
        LEFT(DATENAME(MONTH, MonthList.MonthStart), 3) + N'-'
            + RIGHT(CONVERT(CHAR(4), YEAR(MonthList.MonthStart)), 2),
        COUNT_BIG(Issue.IssueId),
        COALESCE(SUM(
            CASE WHEN Issue.IssueStatus = N'Closed'
                 THEN CONVERT(BIGINT, 1)
                 ELSE CONVERT(BIGINT, 0)
            END
        ), 0),
        3
    FROM MonthList
    LEFT JOIN #ClassifiedIssues AS Issue
        ON Issue.RaisedDate >= MonthList.MonthStart
       AND Issue.RaisedDate < DATEADD(MONTH, 1, MonthList.MonthStart)
       AND (@Department IS NULL OR Issue.Department = @Department)
       AND (@Category IS NULL OR Issue.Category = @Category)
       AND (@Priority IS NULL OR Issue.Priority = @Priority)
       AND (@Status IS NULL OR Issue.IssueStatus = @Status)
    GROUP BY MonthList.MonthStart;

    INSERT INTO #DashboardOutput (Section, Label, Value, RowOrder)
    SELECT N'CATEGORY', Category, COUNT_BIG(*), 4
    FROM #FilteredIssues
    GROUP BY Category;

    INSERT INTO #DashboardOutput (Section, Label, Value, RowOrder)
    SELECT DISTINCT N'FILTER_DEPARTMENT', Department, 0, 5
    FROM #ClassifiedIssues;

    INSERT INTO #DashboardOutput (Section, Label, Value, RowOrder)
    SELECT DISTINCT N'FILTER_CATEGORY', Category, 0, 6
    FROM #ClassifiedIssues;

    INSERT INTO #DashboardOutput (Section, Label, Value, RowOrder)
    SELECT DISTINCT N'FILTER_PRIORITY', Priority, 0, 7
    FROM #ClassifiedIssues;

    INSERT INTO #DashboardOutput (Section, Label, Value, RowOrder)
    SELECT N'FILTER_STATUS', StatusList.Status, 0, 8
    FROM (VALUES
        (N'Closed'),
        (N'In Progress'),
        (N'Pending'),
        (N'Overdue')
    ) AS StatusList(Status);

    INSERT INTO #DashboardOutput (
        Section, Label, Value, IssueId, IssueNumber, Title, Department,
        Category, Priority, Status, AssignedTo, RaisedDate,
        ExpectedTargetDate, OpenDays, RowOrder
    )
    SELECT
        N'ISSUE',
        COALESCE(IssueNumber, N'(No issue number)'),
        DATEDIFF(DAY, RaisedDate, @Today),
        IssueId,
        IssueNumber,
        Title,
        Department,
        Category,
        Priority,
        IssueStatus,
        AssignedTo,
        RaisedDate,
        ExpectedTargetDate,
        DATEDIFF(DAY, RaisedDate, @Today),
        CONVERT(INT, ROW_NUMBER() OVER (ORDER BY RaisedDate DESC, IssueId DESC)) + 9
    FROM #FilteredIssues;

    SELECT
        Section,
        Label,
        Value,
        SecondaryValue,
        IssueId,
        IssueNumber,
        Title,
        Department,
        Category,
        Priority,
        Status,
        AssignedTo,
        RaisedDate,
        ExpectedTargetDate,
        OpenDays
    FROM #DashboardOutput
    ORDER BY RowOrder ASC, Label ASC;
END;
GO

