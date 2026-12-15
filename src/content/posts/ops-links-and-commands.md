---
title: 镜像源和常用命令
published: 2026-04-09
updated: 2026-12-15
tags: [脚本,地址,命令]
category: '命令'
description: 本篇汇总一些常用的镜像源和命令，内容正在持续更新中
draft: false
---

## 镜像源

### Linux 软件源

:::NOTE
推荐使用 LinuxMirrors 换源脚本
:::

::code-group{title="换源脚本" language="bash" default="curl" options='[{"label":"curl","description":"适用于已安装 curl 的环境","code":"bash <(curl -sSL https://linuxmirrors.cn/main.sh)"},{"label":"wget","description":"适用于已安装 wget 的环境。","code":"bash <(wget -qO- https://linuxmirrors.cn/main.sh)"}]'}

1. 备份当前的软件源列表：

```bash
sudo cp /etc/apt/sources.list /etc/apt/sources.list_bak
```

2. 编辑软件源列表：

```bash
sudo vim /etc/apt/sources.list
```

:::NOTE
不会用Vim？ 可以使用nano或者查看 [教程](https://www.runoob.com/linux/linux-vim.html)
:::

3. 替换为国内镜像源

::mirror-switcher{title="Ubuntu 镜像源探测与切换" description="会将 sources.list 中的 Ubuntu 源地址批量替换为所选镜像并执行 apt update" language="bash" default="清华" timeout="3500" options='[{"label":"阿里云","value":"https://mirrors.aliyun.com/ubuntu/","probe":"https://mirrors.aliyun.com/ubuntu/","code":"sudo sed -Ei \"s|https?://[^ ]+/ubuntu/|https://mirrors.aliyun.com/ubuntu/|g\" /etc/apt/sources.list && sudo apt update"},{"label":"清华","value":"https://mirrors.tuna.tsinghua.edu.cn/ubuntu/","probe":"https://mirrors.tuna.tsinghua.edu.cn/ubuntu/","code":"sudo sed -Ei \"s|https?://[^ ]+/ubuntu/|https://mirrors.tuna.tsinghua.edu.cn/ubuntu/|g\" /etc/apt/sources.list && sudo apt update"},{"label":"中科大","value":"https://mirrors.ustc.edu.cn/ubuntu/","probe":"https://mirrors.ustc.edu.cn/ubuntu/","code":"sudo sed -Ei \"s|https?://[^ ]+/ubuntu/|https://mirrors.ustc.edu.cn/ubuntu/|g\" /etc/apt/sources.list && sudo apt update"}]'}

### Python / Pypi 镜像源

::mirror-switcher{title="Python / PyPI 镜像源探测与切换" description="绿色圆点表示当前浏览器可以连通，红色感叹号表示超时或失败" language="bash" default="清华 TUNA" timeout="3500" options='[{"label":"清华 TUNA","value":"https://pypi.tuna.tsinghua.edu.cn/simple","probe":"https://pypi.tuna.tsinghua.edu.cn/simple","code":"pip config set global.index-url https://pypi.tuna.tsinghua.edu.cn/simple"},{"label":"华为云","value":"https://repo.huaweicloud.com/repository/pypi/simple","probe":"https://repo.huaweicloud.com/repository/pypi/simple","code":"pip config set global.index-url https://repo.huaweicloud.com/repository/pypi/simple"},{"label":"阿里云","value":"https://mirrors.aliyun.com/pypi/simple","probe":"https://mirrors.aliyun.com/pypi/simple","code":"pip config set global.index-url https://mirrors.aliyun.com/pypi/simple"},{"label":"腾讯云","value":"https://mirrors.cloud.tencent.com/pypi/simple","probe":"https://mirrors.cloud.tencent.com/pypi/simple","code":"pip config set global.index-url https://mirrors.cloud.tencent.com/pypi/simple"},{"label":"上海交大","value":"https://mirror.sjtu.edu.cn/pypi/web/simple","probe":"https://mirror.sjtu.edu.cn/pypi/web/simple","code":"pip config set global.index-url https://mirror.sjtu.edu.cn/pypi/web/simple"},{"label":"中科大","value":"https://mirrors.ustc.edu.cn/pypi/simple","probe":"https://mirrors.ustc.edu.cn/pypi/simple","code":"pip config set global.index-url https://mirrors.ustc.edu.cn/pypi/simple"}]'}

如果你只想手动执行，也可以直接复制：

```bash
pip install -i https://pypi.tuna.tsinghua.edu.cn/simple --upgrade pip
pip install -i <MIRROR_URL> numpy
```

### Conda 镜像源

先生成配置文件（已有配置文件可跳过）：

```bash
conda config --set show_channel_urls yes
```

编辑用户目录下的 `.condarc` 文件（已自动按当前系统切换）：

::code-group{title="打开 .condarc 配置文件" description="已按当前浏览器系统自动切换对应命令，修改前建议先备份" language="bash" default="Linux" options='[{"label":"Linux","os":"linux","description":"使用 nano 编辑 ~/.condarc","code":"cp ~/.condarc ~/.condarc.bak 2>/dev/null || true\nnano ~/.condarc"},{"label":"macOS","os":"macos","description":"使用 nano 或 TextEdit 编辑 ~/.condarc","code":"cp ~/.condarc ~/.condarc.bak 2>/dev/null || true\nnano ~/.condarc"},{"label":"Windows","os":"windows","description":"在 PowerShell 中用记事本打开用户目录下的 .condarc","code":"notepad \"$HOME\\.condarc\""}]'}

::mirror-switcher{title="Conda 镜像源探测与切换" description="选择镜像后复制 YAML 配置到 .condarc 文件中，不是直接在终端执行" language="yaml" default="清华 TUNA" timeout="3500" options='[{"label":"清华 TUNA","value":"https://mirrors.tuna.tsinghua.edu.cn/anaconda","probe":"https://mirrors.tuna.tsinghua.edu.cn/anaconda/cloud/conda-forge/noarch/","code":"channels:\n  - defaults\nshow_channel_urls: true\ndefault_channels:\n  - https://mirrors.tuna.tsinghua.edu.cn/anaconda/pkgs/main\n  - https://mirrors.tuna.tsinghua.edu.cn/anaconda/pkgs/r\n  - https://mirrors.tuna.tsinghua.edu.cn/anaconda/pkgs/msys2\ncustom_channels:\n  conda-forge: https://mirrors.tuna.tsinghua.edu.cn/anaconda/cloud"},{"label":"北外 BFSU","value":"https://mirrors.bfsu.edu.cn/anaconda","probe":"https://mirrors.bfsu.edu.cn/anaconda/cloud/conda-forge/noarch/","code":"channels:\n  - defaults\nshow_channel_urls: true\ndefault_channels:\n  - https://mirrors.bfsu.edu.cn/anaconda/pkgs/main\n  - https://mirrors.bfsu.edu.cn/anaconda/pkgs/r\n  - https://mirrors.bfsu.edu.cn/anaconda/pkgs/msys2\ncustom_channels:\n  conda-forge: https://mirrors.bfsu.edu.cn/anaconda/cloud"}]'}

如果只使用 conda-forge（例如 Miniforge），可以改用下面的配置，不需要添加 defaults：

```yaml
channels:
  - conda-forge
  - nodefaults
show_channel_urls: true
custom_channels:
  conda-forge: https://mirrors.tuna.tsinghua.edu.cn/anaconda/cloud
```

保存配置后清理索引缓存，并查看当前软件源：

```bash
conda clean -i -y
conda info
```

测试安装：

```bash
conda create -n mirror-test numpy
```

:::NOTE
如果慢在 `Solving environment` 而不是下载软件包，可以尝试使用 `conda config --set solver libmamba`（需要支持 libmamba 的 Conda 版本，较新版本已默认启用）。各镜像站同步的频道和平台可能不同，使用 defaults 还需遵守 Anaconda 官方仓库的服务条款。
:::

参考：[清华 TUNA](https://mirrors.tuna.tsinghua.edu.cn/help/anaconda/) / [北外 BFSU](https://mirrors.bfsu.edu.cn/help/anaconda/)

### uv（Python 包管理器）

`uv` 的加速分为两部分：**PyPI 依赖包镜像**（`UV_DEFAULT_INDEX`）和 **Python 解释器下载镜像**（`UV_PYTHON_INSTALL_MIRROR`）。

::mirror-switcher{title="uv PyPI 依赖包镜像源探测与切换" description="设置 UV_DEFAULT_INDEX 即可加速 uv pip install / uv add" language="bash" default="清华 TUNA" timeout="3500" options='[{"label":"清华 TUNA","value":"https://pypi.tuna.tsinghua.edu.cn/simple","probe":"https://pypi.tuna.tsinghua.edu.cn/simple","codes":{"linux":"echo \u0027export UV_DEFAULT_INDEX=\"https://pypi.tuna.tsinghua.edu.cn/simple\"\u0027 >> ~/.bashrc && source ~/.bashrc","macos":"echo \u0027export UV_DEFAULT_INDEX=\"https://pypi.tuna.tsinghua.edu.cn/simple\"\u0027 >> ~/.zshrc && source ~/.zshrc","windows":"$env:UV_DEFAULT_INDEX=\"https://pypi.tuna.tsinghua.edu.cn/simple\"\n[Environment]::SetEnvironmentVariable(\"UV_DEFAULT_INDEX\", \"https://pypi.tuna.tsinghua.edu.cn/simple\", \"User\")"}},{"label":"阿里云","value":"https://mirrors.aliyun.com/pypi/simple","probe":"https://mirrors.aliyun.com/pypi/simple","codes":{"linux":"echo \u0027export UV_DEFAULT_INDEX=\"https://mirrors.aliyun.com/pypi/simple\"\u0027 >> ~/.bashrc && source ~/.bashrc","macos":"echo \u0027export UV_DEFAULT_INDEX=\"https://mirrors.aliyun.com/pypi/simple\"\u0027 >> ~/.zshrc && source ~/.zshrc","windows":"$env:UV_DEFAULT_INDEX=\"https://mirrors.aliyun.com/pypi/simple\"\n[Environment]::SetEnvironmentVariable(\"UV_DEFAULT_INDEX\", \"https://mirrors.aliyun.com/pypi/simple\", \"User\")"}},{"label":"华为云","value":"https://repo.huaweicloud.com/repository/pypi/simple","probe":"https://repo.huaweicloud.com/repository/pypi/simple","codes":{"linux":"echo \u0027export UV_DEFAULT_INDEX=\"https://repo.huaweicloud.com/repository/pypi/simple\"\u0027 >> ~/.bashrc && source ~/.bashrc","macos":"echo \u0027export UV_DEFAULT_INDEX=\"https://repo.huaweicloud.com/repository/pypi/simple\"\u0027 >> ~/.zshrc && source ~/.zshrc","windows":"$env:UV_DEFAULT_INDEX=\"https://repo.huaweicloud.com/repository/pypi/simple\"\n[Environment]::SetEnvironmentVariable(\"UV_DEFAULT_INDEX\", \"https://repo.huaweicloud.com/repository/pypi/simple\", \"User\")"}},{"label":"腾讯云","value":"https://mirrors.cloud.tencent.com/pypi/simple","probe":"https://mirrors.cloud.tencent.com/pypi/simple","codes":{"linux":"echo \u0027export UV_DEFAULT_INDEX=\"https://mirrors.cloud.tencent.com/pypi/simple\"\u0027 >> ~/.bashrc && source ~/.bashrc","macos":"echo \u0027export UV_DEFAULT_INDEX=\"https://mirrors.cloud.tencent.com/pypi/simple\"\u0027 >> ~/.zshrc && source ~/.zshrc","windows":"$env:UV_DEFAULT_INDEX=\"https://mirrors.cloud.tencent.com/pypi/simple\"\n[Environment]::SetEnvironmentVariable(\"UV_DEFAULT_INDEX\", \"https://mirrors.cloud.tencent.com/pypi/simple\", \"User\")"}}]' }

如果你还需要加速 `uv python install` 下载 Python 解释器，可同时配置南京大学镜像：

::code-group{title="uv Python 解释器镜像配置" description="已按当前浏览器系统自动切换对应环境变量配置命令" language="bash" default="Linux" options='[{"label":"Linux","os":"linux","description":"写入 ~/.bashrc 并立即生效","code":"echo \u0027export UV_PYTHON_INSTALL_MIRROR=\"https://mirror.nju.edu.cn/github-release/astral-sh/python-build-standalone\"\u0027 >> ~/.bashrc && source ~/.bashrc"},{"label":"macOS","os":"macos","description":"写入 ~/.zshrc 并立即生效","code":"echo \u0027export UV_PYTHON_INSTALL_MIRROR=\"https://mirror.nju.edu.cn/github-release/astral-sh/python-build-standalone\"\u0027 >> ~/.zshrc && source ~/.zshrc"},{"label":"Windows","os":"windows","description":"PowerShell 当前会话生效并写入用户环境变量","code":"$env:UV_PYTHON_INSTALL_MIRROR=\"https://mirror.nju.edu.cn/github-release/astral-sh/python-build-standalone\"\n[Environment]::SetEnvironmentVariable(\"UV_PYTHON_INSTALL_MIRROR\", \"https://mirror.nju.edu.cn/github-release/astral-sh/python-build-standalone\", \"User\")"}]'}

也可以在项目根目录的 `pyproject.toml` 中为单个项目指定默认源：

```toml
[[tool.uv.index]]
url = "https://pypi.tuna.tsinghua.edu.cn/simple"
default = true
```

### Node.js

#### NVM（官方Node.js管理器）： 

::mirror-switcher{title="NVM 安装与镜像配置探测与切换" description="Linux / macOS 使用官方 nvm（v0.41.0），Windows 使用 nvm-windows" language="bash" default="GitHub 官方" timeout="3500" options='[{"label":"GitHub 官方","value":"https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh","probe":"https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh","codes":{"linux":"curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash\n# 如需加速 Node.js 二进制下载：\necho \u0027export NVM_NODEJS_ORG_MIRROR=\"https://npmmirror.com/mirrors/node\"\u0027 >> ~/.bashrc && source ~/.bashrc","macos":"curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash\n# 如需加速 Node.js 二进制下载：\necho \u0027export NVM_NODEJS_ORG_MIRROR=\"https://npmmirror.com/mirrors/node\"\u0027 >> ~/.zshrc && source ~/.zshrc","windows":"winget install CoreyButler.NVMforWindows\n# 安装完成后配置国内下载镜像：\nnvm node_mirror https://npmmirror.com/mirrors/node/\nnvm npm_mirror https://npmmirror.com/mirrors/npm/"}},{"label":"Gitee 加速脚本","value":"https://gitee.com/iamzhihuix/nvm-install-cn/raw/main/install.sh","probe":"https://gitee.com/iamzhihuix/nvm-install-cn/raw/main/install.sh","codes":{"linux":"/bin/bash -c \"$(curl -fsSL https://gitee.com/iamzhihuix/nvm-install-cn/raw/main/install.sh)\"","macos":"/bin/bash -c \"$(curl -fsSL https://gitee.com/iamzhihuix/nvm-install-cn/raw/main/install.sh)\"","windows":"# Windows 请使用 nvm-windows 并切换 npmmirror 镜像：\nwinget install CoreyButler.NVMforWindows\nnvm node_mirror https://npmmirror.com/mirrors/node/\nnvm npm_mirror https://npmmirror.com/mirrors/npm/"}}]'}

完成后，安装 Node.js：

```bash
nvm i 24
```

设置默认版本

```bash
nvm use 24
nvm alias default 24
```

#### NPM 镜像源

::mirror-switcher{title="NPM 镜像源探测与切换（当前用户）" description="绿色圆点表示当前浏览器可以连通，红色感叹号表示超时或失败" language="bash" default="npmmirror" timeout="3500" options='[{"label":"npmmirror","value":"https://registry.npmmirror.com","probe":"https://registry.npmmirror.com","code":"npm config set registry https://registry.npmmirror.com"},{"label":"华为云","value":"https://mirrors.huaweicloud.com/repository/npm/","probe":"https://mirrors.huaweicloud.com/repository/npm/","code":"npm config set registry https://mirrors.huaweicloud.com/repository/npm/"},{"label":"腾讯云","value":"https://mirrors.cloud.tencent.com/npm/","probe":"https://mirrors.cloud.tencent.com/npm/","code":"npm config set registry https://mirrors.cloud.tencent.com/npm/"}]'}

::mirror-switcher{title="NPM 镜像源探测与切换（全局）" language="bash" default="npmmirror" timeout="3500" options='[{"label":"npmmirror","value":"https://registry.npmmirror.com","probe":"https://registry.npmmirror.com","codes":{"linux":"sudo npm config -g set registry https://registry.npmmirror.com","macos":"sudo npm config -g set registry https://registry.npmmirror.com","windows":"npm config -g set registry https://registry.npmmirror.com"}},{"label":"华为云","value":"https://mirrors.huaweicloud.com/repository/npm/","probe":"https://mirrors.huaweicloud.com/repository/npm/","codes":{"linux":"sudo npm config -g set registry https://mirrors.huaweicloud.com/repository/npm/","macos":"sudo npm config -g set registry https://mirrors.huaweicloud.com/repository/npm/","windows":"npm config -g set registry https://mirrors.huaweicloud.com/repository/npm/"}},{"label":"腾讯云","value":"https://mirrors.cloud.tencent.com/npm/","probe":"https://mirrors.cloud.tencent.com/npm/","codes":{"linux":"sudo npm config -g set registry https://mirrors.cloud.tencent.com/npm/","macos":"sudo npm config -g set registry https://mirrors.cloud.tencent.com/npm/","windows":"npm config -g set registry https://mirrors.cloud.tencent.com/npm/"}}]'}

如果使用 `pnpm` 或 `yarn`，也可以使用相同的镜像源地址：

```bash
pnpm config set registry https://registry.npmmirror.com
yarn config set registry https://registry.npmmirror.com
```

### Go 模块代理

::mirror-switcher{title="Go 模块代理探测与切换" description="绿色圆点表示当前浏览器可以连通，红色感叹号表示超时或失败" language="bash" default="七牛" timeout="3500" options='[{"label":"官方","value":"https://goproxy.io","probe":"https://goproxy.io","code":"go env -w GOPROXY=https://goproxy.io,direct"},{"label":"七牛","value":"https://goproxy.cn","probe":"https://goproxy.cn","code":"go env -w GOPROXY=https://goproxy.cn,direct"},{"label":"阿里云","value":"https://mirrors.aliyun.com/goproxy/","probe":"https://mirrors.aliyun.com/goproxy/","code":"go env -w GOPROXY=https://mirrors.aliyun.com/goproxy/,direct"}]'}

如果你只想手动执行，也可以直接复制下面任意一条：

```bash
go env -w GOPROXY=https://goproxy.cn,direct
go env -w GOPROXY=https://mirrors.aliyun.com/goproxy/,direct
go env -w GOPROXY=https://goproxy.io,direct
```


### Docker

#### 安装脚本

:::NOTE
推荐使用 LinuxMirrors 的 Docker 安装脚本，方便快捷
:::

::code-group{title="安装脚本" description="按你当前环境选择命令，适合在同一位置切换 curl / wget 等不同写法。" language="bash" default="curl" options='[{"label":"curl","description":"适用于已安装 curl 的环境","code":"bash <(curl -sSL https://linuxmirrors.cn/docker.sh)"},{"label":"wget","description":"适用于已安装 wget 的环境","code":"bash <(wget -qO- https://linuxmirrors.cn/docker.sh)"}]'}

#### 镜像源（仅支持合法镜像）

::mirror-switcher{title="Docker 镜像地址探测与切换（临时拉取）" description="选择镜像前缀后会生成 docker pull 示例命令" language="bash" default="毫秒镜像" timeout="3500" options='[{"label":"毫秒镜像","value":"https://docker.1ms.run","probe":"https://docker.1ms.run","code":"docker pull docker.1ms.run/library/nginx:latest"},{"label":"轩辕镜像","value":"https://docker.xuanyuan.me","probe":"https://docker.xuanyuan.me","code":"docker pull docker.xuanyuan.me/library/nginx:latest"},{"label":"1Panel","value":"https://docker.1panel.live","probe":"https://docker.1panel.live","code":"docker pull docker.1panel.live/library/nginx:latest"},{"label":"DaoCloud","value":"https://docker.m.daocloud.io","probe":"https://docker.m.daocloud.io","code":"docker pull docker.m.daocloud.io/library/nginx:latest"}]'}

如需长期生效（无需每次手动加前缀），可配置 Docker `daemon.json`：

::code-group{title="Docker 镜像源长期配置（daemon.json）" description="配置后重启 Docker 即可全局加速 docker.io 镜像拉取" language="bash" default="Linux" options='[{"label":"Linux","os":"linux","description":"写入 /etc/docker/daemon.json 并重启 Docker 服务","code":"sudo mkdir -p /etc/docker\nsudo tee /etc/docker/daemon.json <<-\u0027EOF\u0027\n{\n  \"registry-mirrors\": [\n    \"https://docker.1ms.run\",\n    \"https://docker.xuanyuan.me\",\n    \"https://docker.1panel.live\",\n    \"https://docker.m.daocloud.io\"\n  ]\n}\nEOF\nsudo systemctl daemon-reload && sudo systemctl restart docker"},{"label":"macOS","os":"macos","description":"Docker Desktop → Settings → Docker Engine 中粘贴 JSON 并点击 Apply & Restart（或编辑 ~/.docker/daemon.json）","code":"{\n  \"registry-mirrors\": [\n    \"https://docker.1ms.run\",\n    \"https://docker.xuanyuan.me\",\n    \"https://docker.1panel.live\",\n    \"https://docker.m.daocloud.io\"\n  ]\n}"},{"label":"Windows","os":"windows","description":"Docker Desktop → Settings → Docker Engine 中粘贴 JSON 并点击 Apply & Restart（配置文件位于 %USERPROFILE%\\.docker\\daemon.json）","code":"{\n  \"registry-mirrors\": [\n    \"https://docker.1ms.run\",\n    \"https://docker.xuanyuan.me\",\n    \"https://docker.1panel.live\",\n    \"https://docker.m.daocloud.io\"\n  ]\n}"}]'}

:::NOTE
`daemon.json` 中的 `registry-mirrors` 仅对 Docker Hub（`docker.io`）生效，对 `ghcr.io`、`gcr.io`、`registry.k8s.io` 等第三方仓库无效，这些仓库请使用下方的前缀替换方式拉取。
:::

### GitHub

#### 仓库 / Release 加速

:::CAUTION
注：不会提供GitHub能够登录的代理地址，以下地址仅用于加速GitHub的公开仓库克隆和文件下载，无法登录GitHub账号<br>
请勿在代理链接中携带 Personal Access Token（PAT）或用于访问私有仓库。
:::

::mirror-switcher{title="GitHub 代理地址探测与切换" description="用于加速公开仓库访问与克隆，不支持 GitHub 账号登录" language="bash" default="gh-proxy.com" timeout="3500" options='[{"label":"gh-proxy.com","value":"https://gh-proxy.com/","probe":"https://gh-proxy.com/","code":"git clone https://gh-proxy.com/https://github.com/YourName/YourRepo.git"},{"label":"gh-proxy.org","value":"https://gh-proxy.org/","probe":"https://gh-proxy.org/","code":"git clone https://gh-proxy.org/https://github.com/YourName/YourRepo.git"},{"label":"ghproxy.net","value":"https://ghproxy.net/","probe":"https://ghproxy.net/","code":"git clone https://ghproxy.net/https://github.com/YourName/YourRepo.git"},{"label":"ghfast.top","value":"https://ghfast.top/","probe":"https://ghfast.top/","code":"git clone https://ghfast.top/https://github.com/YourName/YourRepo.git"}]'}

也可以通过 `git config` 设置全局自动替换（仅针对公开 HTTPS 仓库）：

```bash
# 开启全局代理替代
git config --global url."https://gh-proxy.com/https://github.com/".insteadOf "https://github.com/"

# 取消全局代理替代
git config --global --unset url."https://gh-proxy.com/https://github.com/".insteadOf
```

我们推荐您基于开源项目搭建自己的GitHub代理加速服务 https://github.com/hunshcn/gh-proxy

#### GHCR （GitHub Container Registry） 加速

::mirror-switcher{title="GHCR 镜像地址探测与切换" description="用于选择 GHCR 拉取加速地址" language="bash" default="毫秒镜像" timeout="3500" options='[{"label":"毫秒镜像","value":"https://ghcr.1ms.run","probe":"https://ghcr.1ms.run","code":"docker pull ghcr.1ms.run/owner/image:tag"},{"label":"米露云","value":"https://ghcr.milu.moe","probe":"https://ghcr.milu.moe","code":"docker pull ghcr.milu.moe/owner/image:tag"},{"label":"DaoCloud","value":"https://ghcr.m.daocloud.io","probe":"https://ghcr.m.daocloud.io","code":"docker pull ghcr.m.daocloud.io/owner/image:tag"}]'}

拉取完成后，如需要恢复原始镜像名以兼容 `docker-compose.yml`：

```bash
docker tag ghcr.1ms.run/owner/image:tag ghcr.io/owner/image:tag
```

### Rust / Cargo 镜像源

Rust 加速包含 **crates.io 依赖索引**（推荐开启 Sparse 稀疏协议，速度更快）和 **rustup 工具链**两部分。

编辑 `~/.cargo/config.toml`（Windows 为 `%USERPROFILE%\.cargo\config.toml`）：

::mirror-switcher{title="Rust / Cargo 镜像源探测与切换" description="选择镜像后复制 TOML 配置到 ~/.cargo/config.toml 中" language="toml" default="RsProxy（字节跳动）" timeout="3500" options='[{"label":"RsProxy（字节跳动）","value":"https://rsproxy.cn","probe":"https://rsproxy.cn/index/config.json","code":"[source.crates-io]\nreplace-with = \"rsproxy-sparse\"\n\n[source.rsproxy-sparse]\nregistry = \"sparse+https://rsproxy.cn/index/\"\n\n[net]\ngit-fetch-with-cli = true"},{"label":"清华 TUNA","value":"https://mirrors.tuna.tsinghua.edu.cn/crates.io-index","probe":"https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/config.json","code":"[source.crates-io]\nreplace-with = \"tuna\"\n\n[source.tuna]\nregistry = \"sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/\"\n\n[net]\ngit-fetch-with-cli = true"},{"label":"上海交大 SJTU","value":"https://mirrors.sjtug.sjtu.edu.cn/crates.io-index","probe":"https://mirrors.sjtug.sjtu.edu.cn/crates.io-index/config.json","code":"[source.crates-io]\nreplace-with = \"sjtu\"\n\n[source.sjtu]\nregistry = \"sparse+https://mirrors.sjtug.sjtu.edu.cn/crates.io-index/\"\n\n[net]\ngit-fetch-with-cli = true"}]'}

配置 `rustup` 工具链下载镜像：

::mirror-switcher{title="Rustup 工具链镜像源探测与切换" description="用于加速 rustup 安装与更新 Rust 工具链" language="bash" default="RsProxy（字节跳动）" timeout="3500" options='[{"label":"RsProxy（字节跳动）","value":"https://rsproxy.cn","probe":"https://rsproxy.cn/rustup/release-stable.toml","codes":{"linux":"echo \u0027export RUSTUP_DIST_SERVER=\"https://rsproxy.cn\"\u0027 >> ~/.bashrc\necho \u0027export RUSTUP_UPDATE_ROOT=\"https://rsproxy.cn/rustup\"\u0027 >> ~/.bashrc\nsource ~/.bashrc","macos":"echo \u0027export RUSTUP_DIST_SERVER=\"https://rsproxy.cn\"\u0027 >> ~/.zshrc\necho \u0027export RUSTUP_UPDATE_ROOT=\"https://rsproxy.cn/rustup\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","windows":"$env:RUSTUP_DIST_SERVER=\"https://rsproxy.cn\"\n$env:RUSTUP_UPDATE_ROOT=\"https://rsproxy.cn/rustup\"\n[Environment]::SetEnvironmentVariable(\"RUSTUP_DIST_SERVER\", \"https://rsproxy.cn\", \"User\")\n[Environment]::SetEnvironmentVariable(\"RUSTUP_UPDATE_ROOT\", \"https://rsproxy.cn/rustup\", \"User\")"}},{"label":"清华 TUNA","value":"https://mirrors.tuna.tsinghua.edu.cn/rustup","probe":"https://mirrors.tuna.tsinghua.edu.cn/rustup/rustup/release-stable.toml","codes":{"linux":"echo \u0027export RUSTUP_DIST_SERVER=\"https://mirrors.tuna.tsinghua.edu.cn/rustup\"\u0027 >> ~/.bashrc\necho \u0027export RUSTUP_UPDATE_ROOT=\"https://mirrors.tuna.tsinghua.edu.cn/rustup/rustup\"\u0027 >> ~/.bashrc\nsource ~/.bashrc","macos":"echo \u0027export RUSTUP_DIST_SERVER=\"https://mirrors.tuna.tsinghua.edu.cn/rustup\"\u0027 >> ~/.zshrc\necho \u0027export RUSTUP_UPDATE_ROOT=\"https://mirrors.tuna.tsinghua.edu.cn/rustup/rustup\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","windows":"$env:RUSTUP_DIST_SERVER=\"https://mirrors.tuna.tsinghua.edu.cn/rustup\"\n$env:RUSTUP_UPDATE_ROOT=\"https://mirrors.tuna.tsinghua.edu.cn/rustup/rustup\"\n[Environment]::SetEnvironmentVariable(\"RUSTUP_DIST_SERVER\", \"https://mirrors.tuna.tsinghua.edu.cn/rustup\", \"User\")\n[Environment]::SetEnvironmentVariable(\"RUSTUP_UPDATE_ROOT\", \"https://mirrors.tuna.tsinghua.edu.cn/rustup/rustup\", \"User\")"}}]'}

### Homebrew 镜像源

适用于 macOS / Linux，已按当前浏览器系统自动切换 `~/.zshrc`（macOS）与 `~/.bashrc`（Linux）：

::mirror-switcher{title="Homebrew 镜像源探测与切换" description="配置 API、Bottles 与 brew 仓库镜像" language="bash" default="清华 TUNA" timeout="3500" options='[{"label":"清华 TUNA","value":"https://mirrors.tuna.tsinghua.edu.cn/homebrew-bottles","probe":"https://mirrors.tuna.tsinghua.edu.cn/homebrew-bottles/api/formula.jws.json","codes":{"macos":"echo \u0027export HOMEBREW_API_DOMAIN=\"https://mirrors.tuna.tsinghua.edu.cn/homebrew-bottles/api\"\u0027 >> ~/.zshrc\necho \u0027export HOMEBREW_BOTTLE_DOMAIN=\"https://mirrors.tuna.tsinghua.edu.cn/homebrew-bottles\"\u0027 >> ~/.zshrc\necho \u0027export HOMEBREW_BREW_GIT_REMOTE=\"https://mirrors.tuna.tsinghua.edu.cn/git/homebrew/brew.git\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","linux":"echo \u0027export HOMEBREW_API_DOMAIN=\"https://mirrors.tuna.tsinghua.edu.cn/homebrew-bottles/api\"\u0027 >> ~/.bashrc\necho \u0027export HOMEBREW_BOTTLE_DOMAIN=\"https://mirrors.tuna.tsinghua.edu.cn/homebrew-bottles\"\u0027 >> ~/.bashrc\necho \u0027export HOMEBREW_BREW_GIT_REMOTE=\"https://mirrors.tuna.tsinghua.edu.cn/git/homebrew/brew.git\"\u0027 >> ~/.bashrc\nsource ~/.bashrc"}},{"label":"北外 BFSU","value":"https://mirrors.bfsu.edu.cn/homebrew-bottles","probe":"https://mirrors.bfsu.edu.cn/homebrew-bottles/api/formula.jws.json","codes":{"macos":"echo \u0027export HOMEBREW_API_DOMAIN=\"https://mirrors.bfsu.edu.cn/homebrew-bottles/api\"\u0027 >> ~/.zshrc\necho \u0027export HOMEBREW_BOTTLE_DOMAIN=\"https://mirrors.bfsu.edu.cn/homebrew-bottles\"\u0027 >> ~/.zshrc\necho \u0027export HOMEBREW_BREW_GIT_REMOTE=\"https://mirrors.bfsu.edu.cn/git/homebrew/brew.git\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","linux":"echo \u0027export HOMEBREW_API_DOMAIN=\"https://mirrors.bfsu.edu.cn/homebrew-bottles/api\"\u0027 >> ~/.bashrc\necho \u0027export HOMEBREW_BOTTLE_DOMAIN=\"https://mirrors.bfsu.edu.cn/homebrew-bottles\"\u0027 >> ~/.bashrc\necho \u0027export HOMEBREW_BREW_GIT_REMOTE=\"https://mirrors.bfsu.edu.cn/git/homebrew/brew.git\"\u0027 >> ~/.bashrc\nsource ~/.bashrc"}},{"label":"上海交大 SJTU","value":"https://mirror.sjtu.edu.cn/homebrew-bottles","probe":"https://mirror.sjtu.edu.cn/homebrew-bottles/api/formula.jws.json","codes":{"macos":"echo \u0027export HOMEBREW_API_DOMAIN=\"https://mirror.sjtu.edu.cn/homebrew-bottles/api\"\u0027 >> ~/.zshrc\necho \u0027export HOMEBREW_BOTTLE_DOMAIN=\"https://mirror.sjtu.edu.cn/homebrew-bottles\"\u0027 >> ~/.zshrc\necho \u0027export HOMEBREW_BREW_GIT_REMOTE=\"https://mirror.sjtu.edu.cn/git/homebrew/brew.git\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","linux":"echo \u0027export HOMEBREW_API_DOMAIN=\"https://mirror.sjtu.edu.cn/homebrew-bottles/api\"\u0027 >> ~/.bashrc\necho \u0027export HOMEBREW_BOTTLE_DOMAIN=\"https://mirror.sjtu.edu.cn/homebrew-bottles\"\u0027 >> ~/.bashrc\necho \u0027export HOMEBREW_BREW_GIT_REMOTE=\"https://mirror.sjtu.edu.cn/git/homebrew/brew.git\"\u0027 >> ~/.bashrc\nsource ~/.bashrc"}}]'}

### Hugging Face 镜像源

用于加速 AI 模型权重与数据集下载（配合 `huggingface-cli`、`transformers`、`diffusers` 等工具自动生效）：

::code-group{title="HF-Mirror 环境变量配置" description="已按当前浏览器系统自动切换，也可手动切换至 Python 代码内配置" language="bash" default="Linux" options='[{"label":"Linux","os":"linux","description":"写入 ~/.bashrc 并立即生效","code":"echo \u0027export HF_ENDPOINT=\"https://hf-mirror.com\"\u0027 >> ~/.bashrc && source ~/.bashrc"},{"label":"macOS","os":"macos","description":"写入 ~/.zshrc 并立即生效","code":"echo \u0027export HF_ENDPOINT=\"https://hf-mirror.com\"\u0027 >> ~/.zshrc && source ~/.zshrc"},{"label":"Windows","os":"windows","description":"PowerShell 当前会话生效并写入用户环境变量","code":"$env:HF_ENDPOINT=\"https://hf-mirror.com\"\n[Environment]::SetEnvironmentVariable(\"HF_ENDPOINT\", \"https://hf-mirror.com\", \"User\")"},{"label":"Python 代码内","description":"需在 import huggingface_hub / transformers 之前设置","code":"import os\nos.environ[\"HF_ENDPOINT\"] = \"https://hf-mirror.com\""}]'}

### Maven 镜像源

修改 Maven 的 `conf/settings.xml` 或用户目录下的 `~/.m2/settings.xml`（Windows 为 `%USERPROFILE%\.m2\settings.xml`），在 `<mirrors>` 标签内添加：

::mirror-switcher{title="Maven 镜像源探测与切换" description="选择镜像后复制 XML 片段到 settings.xml 的 <mirrors> 节点内" language="xml" default="阿里云" timeout="3500" options='[{"label":"阿里云","value":"https://maven.aliyun.com/repository/public","probe":"https://maven.aliyun.com/repository/public/org/apache/maven/maven-core/maven-metadata.xml","code":"<mirror>\n  <id>aliyunmaven</id>\n  <mirrorOf>central</mirrorOf>\n  <name>阿里云公共仓库</name>\n  <url>https://maven.aliyun.com/repository/public</url>\n</mirror>"},{"label":"华为云","value":"https://repo.huaweicloud.com/repository/maven/","probe":"https://repo.huaweicloud.com/repository/maven/org/apache/maven/maven-core/maven-metadata.xml","code":"<mirror>\n  <id>huaweicloud</id>\n  <mirrorOf>central</mirrorOf>\n  <name>华为云公共仓库</name>\n  <url>https://repo.huaweicloud.com/repository/maven/</url>\n</mirror>"},{"label":"腾讯云","value":"https://mirrors.cloud.tencent.com/nexus/repository/maven-public/","probe":"https://mirrors.cloud.tencent.com/nexus/repository/maven-public/org/apache/maven/maven-core/maven-metadata.xml","code":"<mirror>\n  <id>tencent</id>\n  <mirrorOf>central</mirrorOf>\n  <name>腾讯云公共仓库</name>\n  <url>https://mirrors.cloud.tencent.com/nexus/repository/maven-public/</url>\n</mirror>"}]'}

### Flutter / Dart Pub 镜像源

同时配置 Dart Pub 依赖源与 Flutter SDK 存储镜像：

::mirror-switcher{title="Flutter / Dart Pub 镜像源探测与切换" description="已按当前浏览器系统自动切换对应环境变量配置命令" language="bash" default="Flutter 社区镜像" timeout="3500" options='[{"label":"Flutter 社区镜像","value":"https://pub.flutter-io.cn","probe":"https://pub.flutter-io.cn/api/packages/http","codes":{"linux":"echo \u0027export PUB_HOSTED_URL=\"https://pub.flutter-io.cn\"\u0027 >> ~/.bashrc\necho \u0027export FLUTTER_STORAGE_BASE_URL=\"https://storage.flutter-io.cn\"\u0027 >> ~/.bashrc\nsource ~/.bashrc","macos":"echo \u0027export PUB_HOSTED_URL=\"https://pub.flutter-io.cn\"\u0027 >> ~/.zshrc\necho \u0027export FLUTTER_STORAGE_BASE_URL=\"https://storage.flutter-io.cn\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","windows":"$env:PUB_HOSTED_URL=\"https://pub.flutter-io.cn\"\n$env:FLUTTER_STORAGE_BASE_URL=\"https://storage.flutter-io.cn\"\n[Environment]::SetEnvironmentVariable(\"PUB_HOSTED_URL\", \"https://pub.flutter-io.cn\", \"User\")\n[Environment]::SetEnvironmentVariable(\"FLUTTER_STORAGE_BASE_URL\", \"https://storage.flutter-io.cn\", \"User\")"}},{"label":"清华 TUNA","value":"https://mirrors.tuna.tsinghua.edu.cn/dart-pub","probe":"https://mirrors.tuna.tsinghua.edu.cn/dart-pub/api/packages/http","codes":{"linux":"echo \u0027export PUB_HOSTED_URL=\"https://mirrors.tuna.tsinghua.edu.cn/dart-pub\"\u0027 >> ~/.bashrc\necho \u0027export FLUTTER_STORAGE_BASE_URL=\"https://mirrors.tuna.tsinghua.edu.cn/flutter\"\u0027 >> ~/.bashrc\nsource ~/.bashrc","macos":"echo \u0027export PUB_HOSTED_URL=\"https://mirrors.tuna.tsinghua.edu.cn/dart-pub\"\u0027 >> ~/.zshrc\necho \u0027export FLUTTER_STORAGE_BASE_URL=\"https://mirrors.tuna.tsinghua.edu.cn/flutter\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","windows":"$env:PUB_HOSTED_URL=\"https://mirrors.tuna.tsinghua.edu.cn/dart-pub\"\n$env:FLUTTER_STORAGE_BASE_URL=\"https://mirrors.tuna.tsinghua.edu.cn/flutter\"\n[Environment]::SetEnvironmentVariable(\"PUB_HOSTED_URL\", \"https://mirrors.tuna.tsinghua.edu.cn/dart-pub\", \"User\")\n[Environment]::SetEnvironmentVariable(\"FLUTTER_STORAGE_BASE_URL\", \"https://mirrors.tuna.tsinghua.edu.cn/flutter\", \"User\")"}},{"label":"上海交大 SJTU","value":"https://mirror.sjtu.edu.cn/dart-pub","probe":"https://mirror.sjtu.edu.cn/dart-pub/api/packages/http","codes":{"linux":"echo \u0027export PUB_HOSTED_URL=\"https://mirror.sjtu.edu.cn/dart-pub\"\u0027 >> ~/.bashrc\necho \u0027export FLUTTER_STORAGE_BASE_URL=\"https://mirror.sjtu.edu.cn/flutter\"\u0027 >> ~/.bashrc\nsource ~/.bashrc","macos":"echo \u0027export PUB_HOSTED_URL=\"https://mirror.sjtu.edu.cn/dart-pub\"\u0027 >> ~/.zshrc\necho \u0027export FLUTTER_STORAGE_BASE_URL=\"https://mirror.sjtu.edu.cn/flutter\"\u0027 >> ~/.zshrc\nsource ~/.zshrc","windows":"$env:PUB_HOSTED_URL=\"https://mirror.sjtu.edu.cn/dart-pub\"\n$env:FLUTTER_STORAGE_BASE_URL=\"https://mirror.sjtu.edu.cn/flutter\"\n[Environment]::SetEnvironmentVariable(\"PUB_HOSTED_URL\", \"https://mirror.sjtu.edu.cn/dart-pub\", \"User\")\n[Environment]::SetEnvironmentVariable(\"FLUTTER_STORAGE_BASE_URL\", \"https://mirror.sjtu.edu.cn/flutter\", \"User\")"}}]'}

## 常用命令

### 系统状态与资源监控

查看实时 CPU、内存与进程占用：

```bash
top          # 实时查看系统进程与资源占用（按 P 按 CPU 排序、M 按内存排序、q 退出）
htop         # 更直观的交互式监控工具（需安装：sudo apt install htop）
```

查看内存、磁盘空间与系统负载：

```bash
free -h                                  # 查看内存与 Swap 使用情况
df -h                                    # 查看各分区磁盘剩余空间
du -sh * | sort -hr | head -n 10         # 排查当前目录下占用最大的前 10 个文件/目录
uptime                                   # 查看系统运行时间与平均负载
uname -a                                 # 查看内核版本与系统架构
```

:::tip
清理文件推荐使用 `ncdu`，可以直观地查看目录和文件占用情况并进行删除操作（需安装：`sudo apt install ncdu`）
:::

### 进程与服务管理

查找并终止进程：

```bash
ps aux | grep <关键词>       # 按名称查找进程及 PID
kill <PID>                   # 优雅终止指定进程（SIGTERM）
kill -9 <PID>                # 强制终止指定进程（SIGKILL）
pkill -f <关键词>            # 按命令行关键词批量终止进程
```

`systemd` 服务与日志管理：

```bash
sudo systemctl status <服务名>            # 查看服务运行状态
sudo systemctl start|stop|restart <服务名> # 启动 / 停止 / 重启服务
sudo systemctl enable --now <服务名>      # 设置开机自启并立即启动
sudo systemctl disable <服务名>           # 取消开机自启
journalctl -u <服务名> -f -n 100          # 实时追踪服务最近 100 行日志
```

### 用户与权限管理

修改密码与切换用户：

```bash
passwd                       # 修改当前登录用户的密码
sudo passwd <用户名>          # 修改指定用户密码（修改 root 密码用 sudo passwd root）
su - <用户名>                 # 切换到指定用户并加载其环境变量
sudo -i                      # 切换到 root 交互式 Shell
```

用户与文件权限管理：

```bash
sudo adduser <用户名>                 # 创建新用户（交互式，推荐 Debian/Ubuntu 使用）
sudo usermod -aG sudo <用户名>        # 将用户加入 sudo 管理员组
sudo chmod +x script.sh              # 给脚本添加可执行权限
sudo chmod -R 755 <目录>              # 递归修改目录权限（文件常用 644，目录/可执行常用 755）
sudo chown -R <用户>:<用户组> <路径>  # 递归修改文件或目录的所有者
```

### 网络与端口排查

查看端口占用情况：

::code-group{title="查看端口占用命令" description="按系统已安装工具选择，推荐使用现代 Linux 默认自带的 ss" language="bash" default="ss（推荐）" options='[{"label":"ss（推荐）","description":"查看所有监听中的 TCP/UDP 端口及对应进程","code":"sudo ss -tulnp\n# 按端口号过滤：\nsudo ss -tulnp | grep :8080"},{"label":"lsof","description":"直接查询占用指定端口的进程详情","code":"sudo lsof -i :8080"},{"label":"netstat","description":"传统命令（需安装 net-tools）","code":"sudo netstat -tulnp | grep :8080"}]'}

网络连通性与防火墙（UFW）：

```bash
ip addr                      # 查看本机网卡与 IP 地址
curl -I https://example.com  # 仅请求 HTTP 响应头，快速测试接口连通性
sudo ufw status              # 查看 UFW 防火墙状态与已放行规则
sudo ufw allow 80/tcp        # 放行指定端口（如 80、443、22）
sudo ufw delete allow 80/tcp # 删除指定放行规则
```

### 文件查找、日志与压缩归档

日志查看与内容检索：

```bash
tail -f -n 100 app.log               # 实时追踪日志文件末尾 100 行
grep -rn "ERROR" ./logs              # 递归搜索包含关键词的文件与行号
find /var/log -name "*.log" -mtime +7 # 查找 7 天前修改的 .log 文件
```

常用压缩与解压：

::code-group{title="压缩与解压命令" description="切换查看 .tar.gz 与 .zip 的常用写法" language="bash" default="tar.gz" options='[{"label":"tar.gz","description":"Linux 最常用的归档压缩格式","code":"# 压缩\ntar -czvf archive.tar.gz <目录或文件>\n# 解压到当前目录\ntar -xzvf archive.tar.gz\n# 解压到指定目录\ntar -xzvf archive.tar.gz -C /target/dir"},{"label":"zip","description":"跨平台通用的压缩格式（需安装 zip / unzip）","code":"# 压缩目录\nzip -r archive.zip <目录>\n# 解压到指定目录\nunzip archive.zip -d /target/dir"}]'}

跨服务器文件传输：

```bash
scp -r ./local_dir user@host:/remote/path         # 通过 SSH 复制文件或目录
rsync -avz --progress ./src/ user@host:/dest/     # 增量同步文件并显示进度（支持断点续传）
```

### Docker 常用命令速查

```bash
docker ps -a                                 # 查看所有容器（含已停止）
docker logs -f --tail 100 <容器名>           # 实时查看容器最近 100 行日志
docker exec -it <容器名> bash                # 进入容器交互式终端（Alpine 镜像可用 sh）
docker compose up -d                         # 后台启动 Compose 服务
docker compose pull && docker compose up -d  # 拉取最新镜像并无感重建更新
docker compose down                          # 停止并移除 Compose 容器与网络
```

:::CAUTION
清理磁盘时可使用 `docker image prune -a` 清理未使用的镜像；执行 `docker system prune -af --volumes` 会同时删除未挂载的数据卷，操作前请确认没有重要数据。
:::

### PowerShell 运行 ps1 脚本（绕过执行策略）

Windows PowerShell 5.1 在 Windows 客户端上的默认执行策略为 `Restricted`，会阻止运行脚本；Windows Server 的默认值为 `RemoteSigned`。执行策略控制脚本和配置文件是否可以运行，不同策略的主要区别如下：

先查看当前设置和最终生效的策略：

```powershell
Get-ExecutionPolicy -List
Get-ExecutionPolicy
```

- `RemoteSigned`：本机创建的脚本可以运行；从 Internet 下载的脚本需要受信任发布者的数字签名。若已检查并确认某个下载脚本可信，也可对该文件使用 `Unblock-File`，不必更改整机策略。
- `Bypass`：不阻止脚本、不显示警告或提示。适合明确知道脚本来源和内容时临时使用，不建议作为日常或整机默认设置。
- `Restricted`：不允许运行脚本，也不加载 PowerShell 配置文件。

按需要选择设置方式：

- **只运行一次脚本**：用 `Bypass` 启动一个新进程，只影响这次运行，不会修改用户或计算机的持久设置。按使用的 PowerShell 版本切换命令：

::code-group{title="单次运行脚本（临时 Bypass）" description="只对启动脚本的新进程生效；将脚本路径替换为实际路径" language="powershell" default="Windows PowerShell 5.1" options='[{"label":"Windows PowerShell 5.1","description":"使用 powershell.exe","code":"powershell -ExecutionPolicy Bypass -File \".\\script.ps1\""},{"label":"PowerShell 7","description":"使用 pwsh.exe","code":"pwsh -ExecutionPolicy Bypass -File \".\\script.ps1\""}]'}

- **日常运行自己编写的脚本**：建议只为当前用户设置 `RemoteSigned`，通常不需要管理员权限。

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

- **为整台计算机的所有用户设置**：指定 `LocalMachine`；需要以管理员身份运行 PowerShell。

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope LocalMachine
```

- **撤销当前用户的设置**：设为 `Undefined`，让其他作用域的设置决定有效策略。

```powershell
Set-ExecutionPolicy -ExecutionPolicy Undefined -Scope CurrentUser
```

`-Scope` 决定设置影响范围：`Process` 仅当前 PowerShell 进程/会话，关闭后失效；`CurrentUser` 仅当前用户；`LocalMachine` 影响整台计算机的所有用户（默认范围）。策略优先级从高到低为 `MachinePolicy`、`UserPolicy`（组策略）、`Process`、`CurrentUser`、`LocalMachine`；组策略设置的前两项不能用 `Set-ExecutionPolicy` 修改，并会覆盖本地设置。因此，最终生效策略可能与刚设置的值不同。Windows PowerShell（`powershell.exe`）和 PowerShell 7（`pwsh.exe`）分别管理执行策略，彼此的设置不互通。执行策略不是安全边界，运行脚本前仍应确认来源并检查内容。

参考：[Set-ExecutionPolicy（Microsoft Learn）](https://learn.microsoft.com/zh-cn/powershell/module/microsoft.powershell.security/set-executionpolicy?view=powershell-7.6)
