"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Clock, ExternalLink, FileText, Layers, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { ErrorLine, Input, Loading, Pill, Section } from "@/components/admin/kit";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { db, revalidateStorefront } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import {
  POLICY_SLUGS,
  STOREFRONT_POLICIES_KEY,
  buildDefaultPoliciesMap,
  formatPolicyUpdatedAt,
  fullTextToSections,
  getDefaultPolicy,
  normalizeStorefrontPolicies,
  sectionToText,
  sectionsToFullText,
  textToSectionBody,
  type PolicyDefinition,
  type PolicySectionData,
  type PolicySlug,
  type StorefrontPoliciesMap
} from "@/lib/storefront-policies";
import { useToast } from "@/state/toast";

const TAB_LABELS: Record<PolicySlug, string> = {
  privacy: "Privacy Policy",
  terms: "Terms & Conditions",
  returns: "Replacement & Refunds",
  shipping: "Shipping Policy"
};

type EditorMode = "sections" | "fulltext";

export function PolicyEditor() {
  const toast = useToast();
  const q = useAdminQuery(async () => {
    const { data, error } = await db()
      .from("site_content")
      .select("value")
      .eq("key", STOREFRONT_POLICIES_KEY)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return {
      existsInDb: Boolean(data?.value),
      policies: normalizeStorefrontPolicies(data?.value)
    };
  });

  const [all, setAll] = useState<StorefrontPoliciesMap>(() => buildDefaultPoliciesMap());
  const [slug, setSlug] = useState<PolicySlug>("privacy");
  const [mode, setMode] = useState<EditorMode>("fulltext");
  const [draft, setDraft] = useState<PolicyDefinition>(() => getDefaultPolicy("privacy"));
  const [confirmedText, setConfirmedText] = useState("");
  const [fullText, setFullText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadIntoDraft = (policy: PolicyDefinition) => {
    setDraft(policy);
    setConfirmedText(policy.confirmed.join("\n"));
    setFullText(sectionsToFullText(policy.sections));
  };

  useEffect(() => {
    if (!q.data) return;
    setAll(q.data.policies);
    loadIntoDraft(q.data.policies[slug]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const switchPolicy = (next: PolicySlug) => {
    setSlug(next);
    loadIntoDraft(all[next]);
  };

  const switchMode = (next: EditorMode) => {
    if (next === mode) return;
    if (next === "fulltext") {
      setFullText(sectionsToFullText(draft.sections));
    } else {
      const parsed = fullTextToSections(fullText);
      setDraft((cur) => ({ ...cur, sections: parsed.length ? parsed : [{ title: "Overview", paragraphs: [""] }] }));
    }
    setMode(next);
  };

  const updateSection = (idx: number, patch: Partial<PolicySectionData>) => {
    setDraft((cur) => ({
      ...cur,
      sections: cur.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s))
    }));
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    setDraft((cur) => {
      const target = idx + dir;
      if (target < 0 || target >= cur.sections.length) return cur;
      const next = [...cur.sections];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...cur, sections: next };
    });
  };

  const addSection = () => {
    setDraft((cur) => ({
      ...cur,
      sections: [...cur.sections, { title: "New section", paragraphs: [""] }]
    }));
  };

  const removeSection = (idx: number) => {
    setDraft((cur) => ({
      ...cur,
      sections: cur.sections.filter((_, i) => i !== idx)
    }));
  };

  const savePolicy = async () => {
    const title = draft.title.trim();
    if (!title) {
      toast.push("Title is required.", "error");
      return;
    }
    const finalSections = mode === "fulltext" ? fullTextToSections(fullText) : draft.sections;
    const cleanedSections = finalSections
      .map((s) => ({
        title: s.title.trim() || "Details",
        ...(s.paragraphs?.filter((p) => p.trim()).length ? { paragraphs: s.paragraphs.map((p) => p.trim()).filter(Boolean) } : {}),
        ...(s.bullets?.filter((b) => b.trim()).length ? { bullets: s.bullets.map((b) => b.trim()).filter(Boolean) } : {})
      }))
      .filter((s) => s.paragraphs?.length || s.bullets?.length);

    if (cleanedSections.length === 0) {
      toast.push("Add at least one section or paragraph before saving.", "error");
      return;
    }

    const updatedPolicy: PolicyDefinition = {
      slug,
      title,
      summary: draft.summary.trim(),
      confirmed: confirmedText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
      sections: cleanedSections,
      updatedAt: new Date().toISOString()
    };

    const nextAll: StorefrontPoliciesMap = {
      ...all,
      [slug]: updatedPolicy
    };

    setSaving(true);
    try {
      const { error } = await db().from("site_content").upsert(
        { key: STOREFRONT_POLICIES_KEY, value: nextAll },
        { onConflict: "key" }
      );
      if (error) throw new Error(error.message);
      setAll(nextAll);
      loadIntoDraft(updatedPolicy);
      void revalidateStorefront("site-content");
      toast.push(`${TAB_LABELS[slug]} saved & live! Timestamp updated.`, "success");
    } catch (err) {
      toast.push((err as Error).message || "Could not save policy.", "error");
    } finally {
      setSaving(false);
    }
  };

  const resetCurrentToDefault = () => {
    const def = getDefaultPolicy(slug);
    loadIntoDraft(def);
    toast.push(`Loaded default ${TAB_LABELS[slug]} text. Click Save & Publish to apply.`, "info");
  };

  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;
  if (q.loading && !q.data) return <Loading what="Loading policies" />;

  const updatedLabel = formatPolicyUpdatedAt(draft.updatedAt);

  return (
    <>
      <AdminPageHeader
        title="Privacy, Terms & Policies"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Privacy, Terms & Policies" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StorefrontLink
              href={`/policies/${slug}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-caption font-medium text-ink ring-1 ring-line/80 hover:bg-subtle"
            >
              View live page
              <ExternalLink className="size-3.5" aria-hidden />
            </StorefrontLink>
            <Button type="button" size="sm" className="h-9 rounded-full px-5" loading={saving} onClick={() => void savePolicy()}>
              <Save className="size-3.5" aria-hidden />
              Save &amp; Publish
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {POLICY_SLUGS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => switchPolicy(item)}
            className={classNames(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-caption font-semibold transition-colors",
              slug === item ? "bg-ink text-surface" : "bg-subtle/70 text-ink hover:bg-subtle"
            )}
          >
            <span>{TAB_LABELS[item]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        <Section
          title={TAB_LABELS[slug]}
          aside={
            <div className="flex flex-wrap items-center gap-2">
              {updatedLabel && (
                <Pill tone="ok">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" aria-hidden />
                    Last updated: {updatedLabel}
                  </span>
                </Pill>
              )}
              <Button type="button" size="sm" variant="secondary" className="rounded-full" onClick={resetCurrentToDefault}>
                <RotateCcw className="size-3.5" aria-hidden />
                Load Default
              </Button>
            </div>
          }
        >
          <div className="grid gap-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Input
                label="Page Title"
                value={draft.title}
                onChange={(e) => setDraft((cur) => ({ ...cur, title: e.target.value }))}
                placeholder="Privacy policy"
              />
              <Input
                label="Short Summary (shown under heading)"
                value={draft.summary}
                onChange={(e) => setDraft((cur) => ({ ...cur, summary: e.target.value }))}
                placeholder="Brief one-line description"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="policy-highlights" className="text-caption font-medium text-ink">
                Key Points at a Glance (one bullet per line — leave blank to hide box)
              </label>
              <textarea
                id="policy-highlights"
                rows={3}
                value={confirmedText}
                onChange={(e) => setConfirmedText(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface p-3 text-body-sm leading-relaxed text-ink outline-none focus:border-ink"
                placeholder="One key point per line"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-4">
              <div className="inline-flex rounded-xl bg-subtle p-1">
                <button
                  type="button"
                  onClick={() => switchMode("fulltext")}
                  className={classNames(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-caption font-semibold transition-colors",
                    mode === "fulltext" ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink"
                  )}
                >
                  <FileText className="size-3.5" aria-hidden />
                  Full Text (Replace All)
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("sections")}
                  className={classNames(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-caption font-semibold transition-colors",
                    mode === "sections" ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink"
                  )}
                >
                  <Layers className="size-3.5" aria-hidden />
                  Section Cards
                </button>
              </div>
              <p className="text-[0.6875rem] text-muted">
                Use <code>## Heading</code> for sections, blank lines for paragraphs, and <code>- </code> for bullets. Changes go live immediately with a fresh timestamp.
              </p>
            </div>

            {mode === "fulltext" ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="policy-fulltext" className="text-caption font-medium text-ink">
                  Complete Policy Text (Ctrl+A to replace everything)
                </label>
                <textarea
                  id="policy-fulltext"
                  rows={22}
                  value={fullText}
                  onChange={(e) => setFullText(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface p-4 font-mono text-[0.8125rem] leading-relaxed text-ink outline-none focus:border-ink"
                  placeholder={"## Section heading\nWrite your policy paragraph here.\n\n- Bullet point one\n- Bullet point two"}
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {draft.sections.map((section, idx) => (
                  <div key={idx} className="rounded-xl border border-line/80 bg-page/50 p-4">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className="tabular text-caption font-bold text-muted">{String(idx + 1).padStart(2, "0")}</span>
                      <input
                        type="text"
                        aria-label={`Section ${idx + 1} heading`}
                        value={section.title}
                        onChange={(e) => updateSection(idx, { title: e.target.value })}
                        className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-body-sm font-semibold text-ink outline-none focus:border-ink"
                        placeholder="Section heading"
                      />
                      <button
                        type="button"
                        onClick={() => moveSection(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move section up"
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-subtle disabled:opacity-40"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(idx, 1)}
                        disabled={idx === draft.sections.length - 1}
                        aria-label="Move section down"
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-subtle disabled:opacity-40"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSection(idx)}
                        aria-label="Delete section"
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-danger/30 bg-surface text-danger hover:bg-danger-wash"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={5}
                      aria-label={`Section ${idx + 1} body text`}
                      value={sectionToText(section)}
                      onChange={(e) => {
                        const body = textToSectionBody(e.target.value);
                        updateSection(idx, { paragraphs: body.paragraphs, bullets: body.bullets });
                      }}
                      className="w-full rounded-lg border border-line bg-surface p-3 text-body-sm leading-relaxed text-ink outline-none focus:border-ink"
                      placeholder={"Paragraph text...\n\n- Bullet point"}
                    />
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button type="button" size="sm" variant="secondary" className="rounded-full" onClick={addSection}>
                    <Plus className="size-3.5" aria-hidden />
                    Add Section
                  </Button>
                  <Button type="button" size="sm" className="rounded-full px-5" loading={saving} onClick={() => void savePolicy()}>
                    <Save className="size-3.5" aria-hidden />
                    Save &amp; Publish
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Section>
      </div>
    </>
  );
}
