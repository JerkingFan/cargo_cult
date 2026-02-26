# ML service (PyTorch) — прогноз пробок/времени в пути/разгрузки

Этот сервис использует файлы из `../data`:
- `traffic_model.pth`
- `travel_time_model.pth`
- `unloading_time_model.pth`
- `label_encoders.pkl`
- `scalers.pkl`

Сервис **опциональный**: фронтенд работает и без него (используется текущая эвристика ~40 км/ч и `loadingTime`).

## Запуск

1) Установите Python (3.10+) и добавьте в PATH.

2) Установите зависимости:

```bash
cd ml_service
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

3) Запустите:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8008
```

Проверка:
- `GET http://127.0.0.1:8008/health`

## Важно про входные признаки

`.pth` может быть:
- TorchScript (предпочтительно) — грузится автоматически
- pickled `nn.Module` — может потребовать исходники класса (не рекомендуется)
- `state_dict` — без кода архитектуры не восстановить

В сервисе реализована “мягкая” загрузка: сначала `torch.jit.load`, затем попытка `torch.load`.

По умолчанию сервис принимает **готовые feature-вектора**:
- `POST /predict/travel_time`
- `POST /predict/traffic`
- `POST /predict/unloading_time`

Формат:

```json
{ "features": [[...], [...]] }
```

Если размерность не совпадает с моделью, сервис вернёт понятную ошибку.

> Если ты скажешь/добавишь порядок фич (или дашь скрипт обучения), я подключу автогенерацию фич прямо из пар точек/времени и буду использовать предикты в оптимизаторе.


