# Docker setup

This project runs as a PHP/Apache app with a MySQL database.

## Start the project

```bash
docker compose up --build
```

Open:

- App: http://localhost:8080
- phpMyAdmin: http://localhost:8081

phpMyAdmin login:

- Server: `db`
- User: `root`
- Password: `root_pass`

The PHP app connects to MySQL with:

- Host: `db`
- Database: `paddygua_tracker`
- User: `paddy_user`
- Password: `paddy_pass`

Inside Docker, use `db` as the database host. Do not use `localhost`, because `localhost` would point to the PHP container itself, not the MySQL container.

## Reset the database

The SQL files in `database/` are imported only when the MySQL volume is created for the first time.

To reset and re-import:

```bash
docker compose down -v
docker compose up --build
```

## Useful commands

```bash
docker compose ps
docker compose logs app
docker compose logs db
docker compose exec db mysql -u paddy_user -ppaddy_pass paddygua_tracker
```
