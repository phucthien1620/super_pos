FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd -r -u 10001 app && mkdir -p /bkreq /app/media && chown -R app /app /bkreq  # /bkreq, /app/media (DV-3 ảnh): volume mới thừa hưởng quyền app
USER app
EXPOSE 8000
CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn config.wsgi -b 0.0.0.0:8000 -w 3 --threads 4 --timeout 300 --access-logfile - --no-control-socket"]
