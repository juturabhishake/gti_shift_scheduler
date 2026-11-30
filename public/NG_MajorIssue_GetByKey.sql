USE [gti8_shift_scheduler]
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetMajorIssueByKey
    @Id INT = NULL,
    @IssueNumber NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Id IS NULL AND NULLIF(LTRIM(RTRIM(@IssueNumber)), N'') IS NULL
        THROW 50002, N'An Id or Issue Number is required.', 1;

    IF @Id IS NOT NULL
    BEGIN
        SELECT TOP (1) *
        FROM dbo.tbl_MajorIssues
        WHERE Id = @Id;
    END
    ELSE
    BEGIN
        SELECT TOP (1) *
        FROM dbo.tbl_MajorIssues
        WHERE IssueNumber = @IssueNumber
        ORDER BY Id DESC;
    END
END;
GO
