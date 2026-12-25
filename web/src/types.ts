export type PageKey = "beranda" | "cek-risiko" | "buku-harian" | "audit-data" | "hasil-riset" | "cara-kerja";
export type ScenarioKey = "K1" | "K2" | "K3";

export interface ArtifactsPayload {
  audit: {
    meta: Record<string, any>;
    valid_breakdown: {
      glucose_rows: number;
      insulin_rows: number;
      other_rows: number;
    };
    funnel: Array<{ stage: string; label: string; count: number; pct_of_raw: number | null }>;
    target_summary: {
      total_instances: number;
      positive_count: number;
      negative_count: number;
      positive_rate: number;
    };
    split_summary: {
      train_units: number;
      holdout_units: number;
      train_instances: number;
      holdout_instances: number;
      train_positive_rate: number;
      holdout_positive_rate: number;
      overlap_units: number;
    };
    audit_findings: Array<{
      code: string;
      category: string;
      description: string;
      affected_rows: number;
      action: string;
    }>;
    patient_units: Array<{
      unit_id: string;
      merged_files: string[];
      n_source_files: number;
      record_source: string;
      valid_rows: number;
      split: string;
      instances: number;
      positive_rate: number;
    }>;
    feature_dictionary: Array<{
      name: string;
      scenario_min: ScenarioKey;
      order: number;
      dtype: string;
      unit: string;
      window: string;
      description: string;
      ui_min: number;
      ui_max: number;
      ui_default: number;
    }>;
  };
  eda: {
    meta: { leakage_guard: { scope: string; n_units: number; holdout_excluded: boolean } };
    kpi: {
      train_instances: number;
      train_positive_rate: number;
      median_bg_mg_dl: number;
      iqr_bg_mg_dl: [number, number];
      electronic_unit_ratio: number;
      mean_missing_24h_pct: number;
    };
    target_distribution: Array<{ label: string; class_id: number; count: number; pct: number }>;
    glucose_by_hour: Array<{ hour: number; count: number; q25: number; median: number; q75: number; hypo_rate: number }>;
    glucose_by_measurement_type: Array<{
      code: number;
      label: string;
      count: number;
      min_whisker: number;
      q25: number;
      median: number;
      q75: number;
      max_whisker: number;
      hypo_rate: number;
    }>;
    record_source_breakdown: Array<{ source: string; label: string; n_units: number; n_instances: number; hypo_rate: number }>;
    missingness_24h: Array<{ feature: string; scenario: string; missing_pct: number }>;
    editorial_notes: string[];
  };
  experiments: {
    meta: Record<string, any>;
    e0_baselines: Array<{
      id: string;
      name: string;
      cv_pr_auc: number;
      holdout_pr_auc: number;
      recall: number;
      precision: number;
      f2: number;
      lift: number;
    }>;
    cv_matrix: Array<{
      model: string;
      scenario: ScenarioKey;
      n_features: number;
      grid_size: number;
      best_params: Record<string, any>;
      cv_pr_auc_mean: number;
      cv_pr_auc_std: number;
      default_threshold_05: Record<string, number>;
      tuned_threshold_oof: Record<string, any>;
      train_time_sec: number;
      predict_time_ms: number;
      fold_pr_aucs: number[];
    }>;
    algorithm_details?: Record<
      ScenarioKey,
      Record<
        "KNN" | "DecisionTree" | "GaussianNB",
        {
          scenario: ScenarioKey;
          model: string;
          best_params: Record<string, any>;
          cv_pr_auc_mean: number;
          cv_pr_auc_std: number;
          holdout_cm_oof: {
            threshold: number;
            tp: number;
            fp: number;
            tn: number;
            fn: number;
            pr_auc: number;
            recall: number;
            precision: number;
            f2: number;
            lift: number;
            alert_rate: number;
          };
          holdout_cm_05: {
            threshold: number;
            tp: number;
            fp: number;
            tn: number;
            fn: number;
            pr_auc: number;
            recall: number;
            precision: number;
            f2: number;
            lift: number;
            alert_rate: number;
          };
          permutation_importance_oof: Array<{
            feature: string;
            importance_mean: number;
            importance_std: number;
          }>;
        }
      >
    >;
    e5_reference_models: Array<{
      model: string;
      scenario: ScenarioKey;
      cv_pr_auc: number;
      cv_pr_auc_std: number;
      tuned_threshold_oof: Record<string, any>;
      train_time_sec: number;
      predict_time_ms: number;
    }>;
    e5_imputation_comparison: Array<{
      scenario: ScenarioKey;
      model: string;
      imputer: string;
      label: string;
      cv_pr_auc_mean: number;
      cv_pr_auc_std: number;
      threshold: number;
      recall: number;
      precision: number;
      f2: number;
      cv_time_sec: number;
    }>;
    e5_record_source_eval: Array<{
      scenario: ScenarioKey;
      model: string;
      record_source: string;
      label: string;
      n_units: number;
      n_instances: number;
      prevalence: number;
      pr_auc: number;
      recall: number;
      precision: number;
      f2: number;
    }>;
    statistical_tests: {
      friedman: { statistic: number; p_value: number; significant_005: boolean; n_models: number; n_folds: number };
      wilcoxon_holm: Array<{
        model_a: string;
        model_b: string;
        mean_diff: number;
        p_raw: number;
        p_holm: number;
        significant_005: boolean;
      }>;
    };
    holdout_bootstrap: Array<{
      model: string;
      scenario: ScenarioKey;
      role: string;
      threshold_used: number;
      train_time_sec: number;
      predict_time_ms: number;
      pr_auc: { point: number; ci_low: number; ci_high: number };
      recall: { point: number; ci_low: number; ci_high: number };
      precision: { point: number; ci_low: number; ci_high: number };
      f2: { point: number; ci_low: number; ci_high: number };
      lift: { point: number; ci_low: number; ci_high: number };
    }>;
    e3_per_patient_holdout: Record<
      ScenarioKey,
      {
        summary: {
          n_holdout_units: number;
          pr_auc_median: number;
          pr_auc_iqr: [number, number];
          pr_auc_min: number;
          pr_auc_max: number;
          recall_median: number;
        };
        per_unit: Array<{
          unit_id: string;
          record_source: string;
          n_instances: number;
          n_positive: number;
          prevalence: number;
          pr_auc: number;
          recall: number;
          precision: number;
          f2: number;
          lift: number;
        }>;
      }
    >;
    e4_interpretability: {
      by_scenario: Record<
        ScenarioKey,
        {
          best_model_name: string;
          default_threshold: number;
          optimal_cv_threshold: number;
          constraint_met: boolean;
          default_metrics: Record<string, number>;
          optimal_metrics: Record<string, any>;
          threshold_sweep: Array<{
            threshold: number;
            pr_auc: number;
            recall: number;
            precision: number;
            f2: number;
            lift: number;
            alert_rate: number;
          }>;
          permutation_importance: Array<{
            feature: string;
            importance_mean: number;
            importance_std: number;
          }>;
          permutation_scope: string;
          dt_depth: number;
          dt_n_leaves: number;
          train_time_sec: number;
          predict_time_ms: number;
        }
      >;
    };
  };
  dt_rules: Record<ScenarioKey, string>;
  models_meta: Record<
    ScenarioKey,
    {
      scenario: ScenarioKey;
      model_name: string;
      best_params: Record<string, any>;
      feature_names: string[];
      optimal_threshold: number;
      default_threshold: number;
      train_prevalence: number;
    }
  >;
}

export interface PredictResponse {
  scenario: ScenarioKey;
  model_name: string;
  best_params: Record<string, any>;
  probability: number;
  threshold_used: number;
  optimal_threshold: number;
  default_threshold: number;
  train_prevalence: number;
  lift_vs_prevalence: number;
  status: "alert" | "warning" | "safe";
  status_label: string;
  status_summary: string;
  advisory: string;
  plain_language_factors: Array<{ title: string; detail: string; tone: "alert" | "warning" | "safe" }>;
  dt_decision_path: string[];
  disclaimer: string;
}
