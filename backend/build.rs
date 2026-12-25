fn main() {
    // 告诉 Cargo，migrations 目录里的 SQL 文件变了，后端也需要重新编译。
    // 这样新增的迁移脚本才会被 sqlx::migrate!() 嵌入新的可执行文件

    println!("cargo:rerun-if-changed=migrations");
}
