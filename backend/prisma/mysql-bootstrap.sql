CREATE DATABASE IF NOT EXISTS antiscamdb
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE antiscamdb;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS experiment_results;
DROP TABLE IF EXISTS experiment_runs;
DROP TABLE IF EXISTS retrieval_logs;
DROP TABLE IF EXISTS scam_phone_reports;
DROP TABLE IF EXISTS approved_scam_phones;
DROP TABLE IF EXISTS knowledge_chunks;
DROP TABLE IF EXISTS knowledge_documents;
DROP TABLE IF EXISTS analysis_results;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS conversations;
DROP TABLE IF EXISTS refresh_tokens;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id VARCHAR(191) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER',
  status ENUM('ACTIVE', 'SUSPENDED', 'PENDING') NOT NULL DEFAULT 'ACTIVE',
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE refresh_tokens (
  id VARCHAR(191) PRIMARY KEY,
  user_id VARCHAR(191) NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_refresh_tokens_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  INDEX idx_refresh_tokens_user_id (user_id)
) ENGINE=InnoDB;

CREATE TABLE conversations (
  id VARCHAR(191) PRIMARY KEY,
  user_id VARCHAR(191) NOT NULL,
  title VARCHAR(255) NOT NULL,
  summary TEXT NULL,
  active_topic VARCHAR(191) NULL,
  last_risk_level ENUM('LOW', 'MEDIUM', 'HIGH') NULL,
  last_risk_score INT NULL,
  last_message_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_conversations_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  INDEX idx_conversations_user_updated (user_id, updated_at),
  INDEX idx_conversations_user_last_message (user_id, last_message_at)
) ENGINE=InnoDB;

CREATE TABLE messages (
  id VARCHAR(191) PRIMARY KEY,
  conversation_id VARCHAR(191) NOT NULL,
  sender_type ENUM('USER', 'ASSISTANT', 'SYSTEM') NOT NULL,
  content LONGTEXT NOT NULL,
  message_order INT NOT NULL,
  input_type ENUM('TEXT', 'URL', 'PHONE', 'MIXED') NOT NULL DEFAULT 'TEXT',
  attachments_json JSON NULL,
  token_count INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_messages_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    ON DELETE CASCADE,
  UNIQUE KEY uq_messages_conversation_order (conversation_id, message_order),
  INDEX idx_messages_conversation_created (conversation_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE analysis_results (
  id VARCHAR(191) PRIMARY KEY,
  conversation_id VARCHAR(191) NOT NULL,
  user_message_id VARCHAR(191) NOT NULL,
  assistant_message_id VARCHAR(191) NOT NULL,
  mode ENUM('PROMPT_ONLY', 'RAG', 'RAG_CONTEXT', 'RESEARCH') NOT NULL,
  risk_level ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL,
  risk_score INT NOT NULL,
  confidence_note TEXT NULL,
  summary TEXT NOT NULL,
  suspicious_signs_json JSON NOT NULL,
  evidence_json JSON NOT NULL,
  recommendations_json JSON NOT NULL,
  follow_up_questions_json JSON NOT NULL,
  provider_name VARCHAR(50) NOT NULL DEFAULT 'google',
  model_name VARCHAR(120) NOT NULL,
  retrieval_count INT NOT NULL DEFAULT 0,
  latency_ms INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_analysis_results_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_analysis_results_user_message
    FOREIGN KEY (user_message_id) REFERENCES messages(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_analysis_results_assistant_message
    FOREIGN KEY (assistant_message_id) REFERENCES messages(id)
    ON DELETE CASCADE,
  INDEX idx_analysis_results_conversation_created (conversation_id, created_at),
  INDEX idx_analysis_results_user_message_id (user_message_id),
  INDEX idx_analysis_results_assistant_message_id (assistant_message_id),
  CONSTRAINT chk_analysis_results_risk_score
    CHECK (risk_score >= 0 AND risk_score <= 100)
) ENGINE=InnoDB;

CREATE TABLE knowledge_documents (
  id VARCHAR(191) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  source_type ENUM('OFFICIAL', 'NEWS', 'COMMUNITY', 'INTERNAL', 'FAQ') NOT NULL,
  source_name VARCHAR(191) NULL,
  source_url VARCHAR(500) NULL,
  category VARCHAR(120) NOT NULL,
  content_raw LONGTEXT NOT NULL,
  trust_score DECIMAL(4,2) NOT NULL,
  language VARCHAR(10) NOT NULL DEFAULT 'vi',
  status ENUM('DRAFT', 'ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_knowledge_documents_source_category (source_type, category),
  INDEX idx_knowledge_documents_status_published (status, published_at),
  CONSTRAINT chk_knowledge_documents_trust_score
    CHECK (trust_score >= 0.00 AND trust_score <= 1.00)
) ENGINE=InnoDB;

CREATE TABLE knowledge_chunks (
  id VARCHAR(191) PRIMARY KEY,
  document_id VARCHAR(191) NOT NULL,
  chunk_index INT NOT NULL,
  content LONGTEXT NOT NULL,
  token_count INT NULL,
  vector_ref VARCHAR(191) NULL,
  metadata_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_knowledge_chunks_document
    FOREIGN KEY (document_id) REFERENCES knowledge_documents(id)
    ON DELETE CASCADE,
  UNIQUE KEY uq_knowledge_chunks_document_index (document_id, chunk_index),
  INDEX idx_knowledge_chunks_vector_ref (vector_ref)
) ENGINE=InnoDB;

CREATE TABLE approved_scam_phones (
  id VARCHAR(191) PRIMARY KEY,
  normalized_phone VARCHAR(32) NOT NULL UNIQUE,
  display_phone_number VARCHAR(32) NOT NULL,
  primary_scam_tactic VARCHAR(255) NOT NULL,
  moderation_summary TEXT NULL,
  latest_report_id VARCHAR(191) NULL UNIQUE,
  approved_by_user_id VARCHAR(191) NOT NULL,
  knowledge_document_id VARCHAR(191) NULL UNIQUE,
  first_approved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_approved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_approved_scam_phones_user
    FOREIGN KEY (approved_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_approved_scam_phones_knowledge_document
    FOREIGN KEY (knowledge_document_id) REFERENCES knowledge_documents(id)
    ON DELETE SET NULL,
  INDEX idx_approved_scam_phones_user_id (approved_by_user_id)
) ENGINE=InnoDB;

CREATE TABLE scam_phone_reports (
  id VARCHAR(191) PRIMARY KEY,
  reporter_user_id VARCHAR(191) NOT NULL,
  raw_phone_number VARCHAR(64) NOT NULL,
  normalized_phone VARCHAR(32) NOT NULL,
  scam_tactic VARCHAR(255) NOT NULL,
  details TEXT NULL,
  status ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  reviewed_by_user_id VARCHAR(191) NULL,
  review_note TEXT NULL,
  reviewed_at DATETIME NULL,
  approved_phone_id VARCHAR(191) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_scam_phone_reports_reporter
    FOREIGN KEY (reporter_user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_scam_phone_reports_reviewer
    FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_scam_phone_reports_approved_phone
    FOREIGN KEY (approved_phone_id) REFERENCES approved_scam_phones(id)
    ON DELETE SET NULL,
  INDEX idx_scam_phone_reports_reporter_created (reporter_user_id, created_at),
  INDEX idx_scam_phone_reports_normalized_phone (normalized_phone),
  INDEX idx_scam_phone_reports_status_created (status, created_at),
  INDEX idx_scam_phone_reports_reviewer_id (reviewed_by_user_id),
  INDEX idx_scam_phone_reports_approved_phone_id (approved_phone_id)
) ENGINE=InnoDB;

ALTER TABLE approved_scam_phones
  ADD CONSTRAINT fk_approved_scam_phones_latest_report
  FOREIGN KEY (latest_report_id) REFERENCES scam_phone_reports(id)
  ON DELETE SET NULL;

CREATE TABLE retrieval_logs (
  id VARCHAR(191) PRIMARY KEY,
  conversation_id VARCHAR(191) NULL,
  message_id VARCHAR(191) NULL,
  query_text TEXT NOT NULL,
  top_k INT NOT NULL DEFAULT 5,
  filters_json JSON NULL,
  results_json JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_retrieval_logs_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_retrieval_logs_message
    FOREIGN KEY (message_id) REFERENCES messages(id)
    ON DELETE SET NULL,
  INDEX idx_retrieval_logs_conversation_created (conversation_id, created_at),
  INDEX idx_retrieval_logs_message_id (message_id)
) ENGINE=InnoDB;

CREATE TABLE experiment_runs (
  id VARCHAR(191) PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  mode ENUM('PROMPT_ONLY', 'RAG', 'RAG_CONTEXT', 'RESEARCH') NOT NULL,
  dataset_name VARCHAR(191) NOT NULL,
  status ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'PENDING',
  started_at DATETIME NULL,
  finished_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_experiment_runs_status_created (status, created_at)
) ENGINE=InnoDB;

CREATE TABLE experiment_results (
  id VARCHAR(191) PRIMARY KEY,
  run_id VARCHAR(191) NOT NULL,
  input_text TEXT NOT NULL,
  ground_truth_label VARCHAR(100) NULL,
  predicted_label VARCHAR(100) NULL,
  predicted_score DECIMAL(5,2) NULL,
  is_correct BOOLEAN NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_experiment_results_run
    FOREIGN KEY (run_id) REFERENCES experiment_runs(id)
    ON DELETE CASCADE,
  INDEX idx_experiment_results_run_created (run_id, created_at),
  CONSTRAINT chk_experiment_results_predicted_score
    CHECK (predicted_score IS NULL OR (predicted_score >= 0.00 AND predicted_score <= 100.00))
) ENGINE=InnoDB;

INSERT INTO users (
  id,
  name,
  email,
  password_hash,
  role,
  status
) VALUES
  (
    'seed-admin-001',
    'System Admin',
    'admin@antiscam.local',
    '$2b$10$replace.with.real.hash.before.production',
    'ADMIN',
    'ACTIVE'
  ),
  (
    'seed-user-001',
    'Demo User',
    'user@antiscam.local',
    '$2b$10$replace.with.real.hash.before.production',
    'USER',
    'ACTIVE'
  );
