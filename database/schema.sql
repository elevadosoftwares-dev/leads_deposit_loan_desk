-- DepositDesk (deposits and loans) - SQL Server schema.
-- Applied automatically when the app first connects (src/server/db.server.ts), after creating
-- the database if needed. Safe to re-run: every object is created only if it does not exist.
-- Separate batches with a line containing only GO. To apply by hand:
--   sqlcmd -S <server> -U <user> -P <password> -d leads_deposits_loans -i database/schema.sql

SET NOCOUNT ON;

-- Accounts. role: 'admin' manages everything, 'user' is an approved viewer, NULL is waiting
-- for approval and can read nothing.
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
CREATE TABLE dbo.users (
  id            UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_users PRIMARY KEY DEFAULT NEWID(),
  email         NVARCHAR(320)    NOT NULL CONSTRAINT uq_users_email UNIQUE,
  full_name     NVARCHAR(200)    NOT NULL,
  password_hash NVARCHAR(256)    NOT NULL,
  role          NVARCHAR(10)     NULL CONSTRAINT ck_users_role CHECK (role IN (N'admin', N'user')),
  created_at    DATETIME2(3)     NOT NULL CONSTRAINT df_users_created_at DEFAULT SYSUTCDATETIME()
);

-- Login sessions. token_hash is the SHA-256 of the random token kept in the browser cookie.
IF OBJECT_ID(N'dbo.sessions', N'U') IS NULL
CREATE TABLE dbo.sessions (
  token_hash CHAR(64)         NOT NULL CONSTRAINT pk_sessions PRIMARY KEY,
  user_id    UNIQUEIDENTIFIER NOT NULL
    CONSTRAINT fk_sessions_user REFERENCES dbo.users(id) ON DELETE CASCADE,
  expires_at DATETIME2(3)     NOT NULL,
  created_at DATETIME2(3)     NOT NULL CONSTRAINT df_sessions_created_at DEFAULT SYSUTCDATETIME()
);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_sessions_user_id')
  CREATE INDEX ix_sessions_user_id ON dbo.sessions(user_id);

-- Running numbers for DEP-2026-001 / L-001. NO CACHE avoids jumps after a server restart.
IF OBJECT_ID(N'dbo.deposit_code_seq', N'SO') IS NULL
  EXEC (N'CREATE SEQUENCE dbo.deposit_code_seq AS INT START WITH 1 INCREMENT BY 1 NO CACHE');
IF OBJECT_ID(N'dbo.loan_code_seq', N'SO') IS NULL
  EXEC (N'CREATE SEQUENCE dbo.loan_code_seq AS INT START WITH 1 INCREMENT BY 1 NO CACHE');
GO

-- created_by / created_by_name record who entered a row; they are history, not foreign keys.
-- Deposit status is never stored: it is derived in src/lib/deposits.ts.
IF OBJECT_ID(N'dbo.deposits', N'U') IS NULL
CREATE TABLE dbo.deposits (
  id                 UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_deposits PRIMARY KEY DEFAULT NEWID(),
  code               NVARCHAR(30)     NOT NULL CONSTRAINT uq_deposits_code UNIQUE
    CONSTRAINT df_deposits_code DEFAULT (
      CONCAT(N'DEP-', YEAR(SYSUTCDATETIME()), N'-', FORMAT(NEXT VALUE FOR dbo.deposit_code_seq, N'000'))),
  recipient          NVARCHAR(300)    NOT NULL,
  amount             DECIMAL(14, 2)   NOT NULL CONSTRAINT ck_deposits_amount CHECK (amount > 0),
  currency           NVARCHAR(3)      NOT NULL CONSTRAINT df_deposits_currency DEFAULT N'SGD',
  return_by          DATE             NOT NULL,
  purpose            NVARCHAR(MAX)    NOT NULL,
  requested_by       NVARCHAR(200)    NOT NULL,
  paid_on            DATE             NULL,
  reminder_enabled   BIT              NOT NULL CONSTRAINT df_deposits_reminder_enabled DEFAULT 1,
  reminder_email     NVARCHAR(320)    NULL,
  reminder_cc        NVARCHAR(320)    NULL,
  remind_before      BIT              NOT NULL CONSTRAINT df_deposits_remind_before DEFAULT 1,
  remind_before_days INT              NOT NULL CONSTRAINT df_deposits_remind_before_days DEFAULT 3,
  remind_on_due      BIT              NOT NULL CONSTRAINT df_deposits_remind_on_due DEFAULT 1,
  remind_overdue     BIT              NOT NULL CONSTRAINT df_deposits_remind_overdue DEFAULT 1,
  send_time          NVARCHAR(5)      NOT NULL CONSTRAINT df_deposits_send_time DEFAULT N'09:00',
  timezone           NVARCHAR(50)     NOT NULL CONSTRAINT df_deposits_timezone DEFAULT N'Asia/Singapore',
  created_by         UNIQUEIDENTIFIER NULL,
  created_by_name    NVARCHAR(200)    NULL,
  created_at         DATETIME2(3)     NOT NULL CONSTRAINT df_deposits_created_at DEFAULT SYSUTCDATETIME()
);

IF OBJECT_ID(N'dbo.deposit_returns', N'U') IS NULL
CREATE TABLE dbo.deposit_returns (
  id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_deposit_returns PRIMARY KEY DEFAULT NEWID(),
  deposit_id      UNIQUEIDENTIFIER NOT NULL
    CONSTRAINT fk_deposit_returns_deposit REFERENCES dbo.deposits(id) ON DELETE CASCADE,
  amount          DECIMAL(14, 2)   NOT NULL CONSTRAINT ck_deposit_returns_amount CHECK (amount > 0),
  returned_on     DATE             NOT NULL,
  notes           NVARCHAR(MAX)    NULL,
  created_by      UNIQUEIDENTIFIER NULL,
  created_by_name NVARCHAR(200)    NULL,
  created_at      DATETIME2(3)     NOT NULL CONSTRAINT df_deposit_returns_created_at DEFAULT SYSUTCDATETIME()
);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_deposit_returns_deposit_id')
  CREATE INDEX ix_deposit_returns_deposit_id ON dbo.deposit_returns(deposit_id);

IF OBJECT_ID(N'dbo.loans', N'U') IS NULL
CREATE TABLE dbo.loans (
  id                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_loans PRIMARY KEY DEFAULT NEWID(),
  code                 NVARCHAR(30)     NOT NULL CONSTRAINT uq_loans_code UNIQUE
    CONSTRAINT df_loans_code DEFAULT (CONCAT(N'L-', FORMAT(NEXT VALUE FOR dbo.loan_code_seq, N'000'))),
  borrowing_entity     NVARCHAR(300)    NOT NULL,
  lending_bank         NVARCHAR(200)    NOT NULL,
  bank_contact_name    NVARCHAR(200)    NULL,
  bank_contact_details NVARCHAR(320)    NULL,
  amount               DECIMAL(16, 2)   NOT NULL CONSTRAINT ck_loans_amount CHECK (amount > 0),
  currency             NVARCHAR(3)      NOT NULL CONSTRAINT df_loans_currency DEFAULT N'SGD',
  issue_date           DATE             NOT NULL,
  tenure_months        INT              NOT NULL CONSTRAINT ck_loans_tenure CHECK (tenure_months BETWEEN 1 AND 600),
  monthly_instalment   DECIMAL(16, 2)   NOT NULL CONSTRAINT ck_loans_instalment CHECK (monthly_instalment > 0),
  first_due            DATE             NOT NULL,
  repayment_method     NVARCHAR(10)     NOT NULL CONSTRAINT df_loans_method DEFAULT N'automatic'
    CONSTRAINT ck_loans_method CHECK (repayment_method IN (N'automatic', N'transfer')),
  repayment_account    NVARCHAR(400)    NOT NULL,
  notes                NVARCHAR(MAX)    NULL,
  created_by           UNIQUEIDENTIFIER NULL,
  created_at           DATETIME2(3)     NOT NULL CONSTRAINT df_loans_created_at DEFAULT SYSUTCDATETIME(),
  CONSTRAINT ck_loans_first_due CHECK (first_due >= issue_date)
);

-- due_date and scheduled_amount are a snapshot of the terms when the instalment was first
-- paid, so later edits of the loan only change unpaid instalments.
IF OBJECT_ID(N'dbo.loan_payments', N'U') IS NULL
CREATE TABLE dbo.loan_payments (
  id               UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_loan_payments PRIMARY KEY DEFAULT NEWID(),
  loan_id          UNIQUEIDENTIFIER NOT NULL
    CONSTRAINT fk_loan_payments_loan REFERENCES dbo.loans(id) ON DELETE CASCADE,
  instalment_no    INT              NOT NULL CONSTRAINT ck_loan_payments_no CHECK (instalment_no > 0),
  due_date         DATE             NOT NULL,
  scheduled_amount DECIMAL(16, 2)   NOT NULL CONSTRAINT ck_loan_payments_scheduled CHECK (scheduled_amount > 0),
  amount           DECIMAL(16, 2)   NOT NULL CONSTRAINT ck_loan_payments_amount CHECK (amount > 0),
  paid_on          DATE             NOT NULL,
  created_by       UNIQUEIDENTIFIER NULL,
  created_at       DATETIME2(3)     NOT NULL CONSTRAINT df_loan_payments_created_at DEFAULT SYSUTCDATETIME()
);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_loan_payments_loan')
  CREATE INDEX ix_loan_payments_loan ON dbo.loan_payments(loan_id, instalment_no);

-- Attached PDFs: at most one of each kind per loan, removed together with the loan.
IF OBJECT_ID(N'dbo.loan_documents', N'U') IS NULL
CREATE TABLE dbo.loan_documents (
  loan_id     UNIQUEIDENTIFIER NOT NULL
    CONSTRAINT fk_loan_documents_loan REFERENCES dbo.loans(id) ON DELETE CASCADE,
  kind        NVARCHAR(20)     NOT NULL
    CONSTRAINT ck_loan_documents_kind CHECK (kind IN (N'letter-from-bank', N'payment-plan')),
  data        VARBINARY(MAX)   NOT NULL,
  uploaded_at DATETIME2(3)     NOT NULL CONSTRAINT df_loan_documents_uploaded_at DEFAULT SYSUTCDATETIME(),
  CONSTRAINT pk_loan_documents PRIMARY KEY (loan_id, kind)
);
