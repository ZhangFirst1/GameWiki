# 从带 Rust 工具链的镜像开始，并给这个构建阶段起名 build
FROM rust:bookworm AS build
WORKDIR /build

# 把 Cargo 清单、锁文件、构建脚本、Rust 源码和 SQL 迁移复制进去
COPY backend/Cargo.toml backend/Cargo.lock backend/build.rs ./
COPY backend/src/ ./src/
COPY backend/migrations/ ./migrations/
# 构建镜像时编译 Linux release 二进制
RUN cargo build --release --locked

# 开启运行阶段，使用较小的 Debian 基础镜像
FROM debian:bookworm-slim
WORKDIR /app

# 从前一个阶段取出编译好的 gamewiki-backend，放到运行镜像
COPY --from=build /build/target/release/gamewiki-backend /usr/local/bin/gamewiki-backend
# 声明容器内的服务端口
EXPOSE 3000
CMD ["gamewiki-backend"]