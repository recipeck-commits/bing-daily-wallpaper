/** 构建时由 docker build --build-arg 注入的版本信息（见 Dockerfile） */
export interface AppVersion {
  /** 7 位短 SHA，或 unknown（老镜像） */
  sha: string;
  /** 构建时间 ISO 串，或 unknown */
  buildTime: string;
}

export function appVersion(): AppVersion {
  const sha = (process.env.APP_GIT_SHA ?? "").trim();
  const bt = (process.env.APP_BUILD_TIME ?? "").trim();
  return {
    sha: sha && sha !== "unknown" ? sha.slice(0, 7) : "unknown",
    buildTime: bt && bt !== "unknown" ? bt : "unknown",
  };
}
