"use client";

import { useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { Dialog } from "@astryxdesign/core/Dialog";
import { SiteContentData } from "@/lib/types";
import { compareSemver } from "@/lib/format";

const CLIENT_APP_VERSION = "2.4.0";

/** Admin #16: Force-Update & App Version Control Enforcement */
export function VersionGuard({
  versionConfig,
}: {
  versionConfig?: SiteContentData["versionConfig"];
}) {
  const [dismissed, setDismissed] = useState(false);

  if (!versionConfig) return null;
  const needsUpdate =
    compareSemver(CLIENT_APP_VERSION, versionConfig.min_required_version) < 0;
  const hasNewer =
    compareSemver(CLIENT_APP_VERSION, versionConfig.current_version) < 0;

  if (!needsUpdate && !(versionConfig.force_update === 1 && hasNewer)) {
    return null;
  }

  const isBlocking = versionConfig.force_update === 1 && needsUpdate;
  const isOpen = isBlocking || !dismissed;

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isBlocking) setDismissed(true);
      }}
      width={440}
      padding={0}
      purpose={isBlocking ? "required" : "info"}
      aria-label={isBlocking ? "Mandatory App Update Required" : "New App Version Available"}
      className="rounded-2xl bg-white border border-slate-200 shadow-2xl"
    >
      <div className="w-full bg-white text-slate-900 p-6">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-display font-bold text-xl text-[#0B2559]">
          {isBlocking ? "Mandatory App Update Required" : "New App Version Available"}
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          {versionConfig.update_message}
        </p>
        <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
          <div>
            Your Version: <strong className="text-slate-900">v{CLIENT_APP_VERSION}</strong>
          </div>
          <div>
            Minimum Required:{" "}
            <strong className="text-[#E63918]">
              v{versionConfig.min_required_version}
            </strong>
          </div>
          {versionConfig.release_notes && (
            <div className="pt-1 text-slate-500">{versionConfig.release_notes}</div>
          )}
        </div>
        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 min-h-[44px] rounded-xl bg-[#E63918] hover:bg-[#C82E11] text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Update &amp; Reload Now
          </button>
          {!isBlocking && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
            >
              Later
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
