import { useState, type ReactNode } from "react";
import { categories, type Category } from "./categories";
import {
  ACCESS_STATUS_LABELS,
  ACCESS_STATUS_MESSAGES,
  canOpenPublicDelivery,
  getResourceDeliveries,
  type PublicCatalogPhase,
} from "./publicCatalog";
import { isPublishedPublicResource } from "./categoryCounts";
import type { Resource, ResourceDelivery } from "./resources";

const providerLabels = {
  quark: "夸克网盘",
  baidu: "百度网盘",
} as const;

function getEffectivePasscode(delivery: ResourceDelivery): string | null {
  if (delivery.passcode) return delivery.passcode;
  if (delivery.provider === "baidu" && delivery.shareUrl) {
    try {
      const pwd = new URL(delivery.shareUrl).searchParams.get("pwd")?.trim();
      return pwd || null;
    } catch {
      return null;
    }
  }
  return null;
}

export function PublicDeliveryPanel({
  resource,
  onReportIssue,
}: {
  resource: Resource;
  onReportIssue?: () => void;
}) {
  const [copyMessages, setCopyMessages] = useState<Record<number, string>>({});
  const deliveries = getResourceDeliveries(resource);

  if (deliveries.length === 0) {
    return (
      <section className="resource-delivery" aria-label="资料访问信息">
        <p className="resource-delivery-status" role="status">
          该资料尚未配置公开网盘入口。
        </p>
      </section>
    );
  }

  return (
    <>
      {deliveries.map((delivery, index) => {
        const accessLabel = ACCESS_STATUS_LABELS[delivery.accessStatus];
        const accessMessage = delivery.shareUrl === null
          ? "资料信息已公开，但当前分享入口未授权公开。"
          : ACCESS_STATUS_MESSAGES[delivery.accessStatus];
        const canOpen = canOpenPublicDelivery(resource, delivery);
        const effectivePasscode = getEffectivePasscode(delivery);
        const copyMessage = copyMessages[index] ?? "";
        const copyPasscode = async () => {
          if (!effectivePasscode) return;
          try {
            const writeText = navigator.clipboard?.writeText;
            if (typeof writeText !== "function") throw new Error("clipboard-unavailable");
            await writeText.call(navigator.clipboard, effectivePasscode);
            setCopyMessages((prev) => ({ ...prev, [index]: "提取码已复制" }));
          } catch {
            setCopyMessages((prev) => ({ ...prev, [index]: "复制失败，请手动记录提取码。" }));
          }
        };

        return (
          <section
            className="resource-delivery"
            aria-label={index === 0 ? "资料访问信息" : `资料访问信息-${providerLabels[delivery.provider]}`}
            key={`${delivery.provider}-${index}`}
          >
            <div className="resource-delivery-header">
              <div>
                <span className="resource-delivery-eyebrow">资料入口</span>
                <strong>{providerLabels[delivery.provider]}</strong>
              </div>
              {accessLabel && (
                <span className={`resource-access-status resource-access-status-${delivery.accessStatus}`}>
                  {accessLabel}
                </span>
              )}
            </div>
            {accessMessage && (
              <p className="resource-delivery-status" role="status">{accessMessage}</p>
            )}
            {delivery.accessStatus === "verified" && delivery.checkedOn && (
              <p className="resource-delivery-checked">最近人工核验：{delivery.checkedOn}</p>
            )}
            {canOpen && delivery.shareUrl ? (
              <>
                <a
                  className="resource-delivery-link"
                  href={delivery.shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  打开{providerLabels[delivery.provider]}分享
                </a>
                <p className="resource-delivery-tip">
                  {delivery.provider === "quark"
                    ? "打开后点击「保存到网盘」，即可在夸克 App 中随时查看。"
                    : "打开后点击「保存到网盘」，即可在百度网盘中随时查看。"}
                </p>
              </>
            ) : (
              <span className="resource-delivery-disabled" aria-disabled="true">
                当前暂不提供正常访问入口
              </span>
            )}
            {canOpen && effectivePasscode && (
              <div className="resource-passcode">
                <span>提取码</span>
                <code>{effectivePasscode}</code>
                <button type="button" onClick={() => void copyPasscode()}>复制提取码</button>
                <span className="resource-copy-status" role="status" aria-live="polite">
                  {copyMessage}
                </span>
              </div>
            )}
            {onReportIssue && (
              <div className="resource-delivery-footer">
                <button
                  type="button"
                  className="resource-report-link"
                  onClick={onReportIssue}
                >
                  链接打不开？点此反馈补链 →
                </button>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

export function PublicDetail({
  id,
  resourceValues,
  categoryValues = categories,
  catalogPhase,
  catalogStatus,
  onBack,
  render,
}: {
  id: string | null;
  resourceValues: readonly Resource[];
  categoryValues?: readonly Category[];
  catalogPhase: PublicCatalogPhase;
  catalogStatus: string;
  onBack?: () => void;
  render: (resource: Resource) => ReactNode;
}) {
  if (!id) {
    return <DetailRecovery onBack={onBack} message="资料不存在、未发布或已撤回。" />;
  }
  if (catalogPhase === "loading") {
    return <section className="page-section" role="status">正在加载公开资料清单…</section>;
  }
  if (catalogPhase === "error") {
    return (
      <section className="page-section" role="alert">
        {catalogStatus || "公开资料清单暂不可用，请重试。"}
      </section>
    );
  }

  const resource = resourceValues.find((item) => item.id === id);
  const isWithdrawn = resource?.publicationStatus === "withdrawn" ||
    resource?.delivery?.accessStatus === "withdrawn";
  if (!resource || !isPublishedPublicResource(resource, categoryValues)) {
    return (
      <DetailRecovery
        onBack={onBack}
        message={isWithdrawn ? "该资料已撤回，不再提供公开访问入口。" : "资料不存在、未发布或已撤回。"}
      />
    );
  }
  return render(resource);
}

function DetailRecovery({
  message,
  onBack,
}: {
  message: string;
  onBack?: () => void;
}) {
  return (
    <section className="page-section detail-error-page" role="status">
      <p>{message}</p>
      {onBack && (
        <button className="back-button" type="button" onClick={onBack}>
          ← 返回资料列表
        </button>
      )}
    </section>
  );
}
