# syntax=docker/dockerfile:1
FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates curl git clang-19 lld-19 lldb-19 libc6-dev build-essential libicu74 libssl3t64 \
    libwayland-dev libxcb1-dev libxcb-randr0-dev libxkbcommon-dev libfreetype-dev libharfbuzz-dev \
    libfontconfig-dev libdbus-1-dev libatk-bridge2.0-dev libatk1.0-dev pkg-config fonts-dejavu-core mesa-vulkan-drivers libvulkan1 xvfb xauth xdotool \
    dpkg-dev file tar gzip unzip xz-utils && apt-get clean && rm -rf /var/lib/apt/lists/*
# Only the named upstream archives and license texts enter this image.
COPY blood-0.0.30-linux-x86_64.tar.gz wgpu-linux-x86_64-release.zip node-v22.21.1-linux-x64.tar.xz blood-scanner-linux-x86_64 /tmp/toolchain/
RUN cd /tmp/toolchain && printf '%s\n' \
    '634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab  blood-0.0.30-linux-x86_64.tar.gz' \
    '95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a  wgpu-linux-x86_64-release.zip' \
    '680d3f30b24a7ff24b98db5e96f294c0070f8f9078df658da1bce1b9c9873c88  node-v22.21.1-linux-x64.tar.xz' \
    '4ed9dc6b03c88496964c24e12078ae9400be73bc483f4da3c7c0b6dd24a9aa89  blood-scanner-linux-x86_64' | sha256sum --check - \
    && install -Dm755 blood-scanner-linux-x86_64 /opt/blood-scanner/0.20.2/blood-scanner \
    && mkdir -p /opt/blood /opt/wgpu /opt/node && tar -xzf blood-0.0.30-linux-x86_64.tar.gz -C /opt/blood \
    && tar -xJf node-v22.21.1-linux-x64.tar.xz --strip-components=1 -C /opt/node \
    && unzip -q wgpu-linux-x86_64-release.zip -d /opt/wgpu \
    && install -Dm644 -t /usr/local/include/webgpu /opt/wgpu/include/webgpu/webgpu.h /opt/wgpu/include/webgpu/wgpu.h \
    && ln -s /opt/blood/blood /usr/local/bin/blood
COPY LICENSE.MIT LICENSE.APACHE /opt/wgpu/
RUN cd /opt/wgpu && printf '%s\n' \
    'c7fea58d1cfe49634cd92e54fc10a9d871f4b275321a4cd8c09e449122caaeb4  LICENSE.MIT' \
    'a6cba85bc92e0cff7a450b1d873c0eaa2e9fc96bf472df0247a26bec77bf3ff9  LICENSE.APACHE' | sha256sum --check -
ENV PATH="/opt/node/bin:${PATH}" WGPU_PREFIX=/opt/wgpu LIBRARY_PATH=/opt/wgpu/lib BLOOD_CC=clang-19
ENV BLOOD_SCANNER_BIN=/opt/blood-scanner/0.20.2/blood-scanner
RUN blood --version && node --version && test -s /opt/wgpu/lib/libwgpu_native.so \
    && printf '%s\n' /opt/wgpu/lib > /etc/ld.so.conf.d/sinus-wgpu.conf && ldconfig
USER ubuntu
ENV HOME=/home/ubuntu
WORKDIR /home/ubuntu
