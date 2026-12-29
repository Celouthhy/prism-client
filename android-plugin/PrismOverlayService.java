package com.prismclient.bedrock;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.LocalSocket;
import android.net.LocalSocketAddress;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Real Android SYSTEM_ALERT_WINDOW floating overlay service for PRISM CLIENT.
 * Displays a custom centered crosshair (alpha 0.8 for Android 12+ touch pass-through),
 * draggable PRISM quick button, Choreographer overlay refresh readout, widget tap/s
 * counter, and session timer over other apps.
 * Never reads game memory or modifies com.mojang.minecraftpe.
 */
public class PrismOverlayService extends Service {
    public static volatile boolean isRunning = false;

    private static final String CHANNEL_ID = "prism_overlay_channel";
    private static final String PREFS_NAME = "prism_overlay_prefs";
    private static final int NOTIFICATION_ID = 7021;

    private SharedPreferences prefs;
    private WindowManager.LayoutParams pillParams;
    private WindowManager.LayoutParams zoomParams;

    private WindowManager windowManager;
    private View crosshairView;
    private LinearLayout rootWidget;
    private LinearLayout expandedPanel;
    private LinearLayout zoomWidget;
    private TextView zoomBtnLabel;
    private TextView zoomModeText;
    private TextView zoomCompatText;
    private TextView zoomStatusText;
    private TextView zoomDisabledReasonText;
    private TextView fpsText;
    private TextView cpsText;
    private TextView timerText;
    private boolean showCrosshair = true;
    private boolean showFps = true;
    private boolean showZoomButton = true;
    private boolean zoomHookAvailable = false;
    private boolean zoomActive = false;
    private boolean expanded = false;

    private float zoomLevel = 4.0f;
    private int zoomTransitionMs = 180;
    private float zoomSensitivityScale = 0.8f;
    private String zoomMode = "hold";

    private String crosshairStyle = "prism";
    private String crosshairColor = "#00d4ff";
    private int crosshairSize = 16;
    private int crosshairGap = 3;
    private int crosshairThickness = 2;
    private int crosshairOpacity = 92;
    private boolean centerDot = true;

    private int frameCount = 0;
    private long lastFpsTimestamp = 0;
    private long startTimestamp = 0;
    private final List<Long> tapTimes = new ArrayList<>();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Choreographer.FrameCallback frameCallback;

    private final Runnable timerRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isRunning) return;
            long elapsedSec = (System.currentTimeMillis() - startTimestamp) / 1000L;
            long mins = elapsedSec / 60L;
            long secs = elapsedSec % 60L;
            if (timerText != null) {
                timerText.setText(String.format("%02d:%02d", mins, secs));
            }
            pruneTaps();
            if (cpsText != null) {
                cpsText.setText("Widget taps/s: " + tapTimes.size());
            }
            handler.postDelayed(this, 500);
        }
    };

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()
        ));
    }

    private int overlayType() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        windowManager = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        startTimestamp = System.currentTimeMillis();
        isRunning = true;
        startForegroundSafely();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            if ("STOP".equals(intent.getAction())) {
                stopSelf();
                return START_NOT_STICKY;
            }
            showCrosshair = intent.getBooleanExtra("showCrosshair", prefs.getBoolean("showCrosshair", showCrosshair));
            showFps = intent.getBooleanExtra("showFps", prefs.getBoolean("showFps", showFps));
            showZoomButton = intent.getBooleanExtra("showZoomButton", prefs.getBoolean("showZoomButton", showZoomButton));
            prefs.edit()
                .putBoolean("showCrosshair", showCrosshair)
                .putBoolean("showFps", showFps)
                .putBoolean("showZoomButton", showZoomButton)
                .apply();
            zoomLevel = Math.max(2.0f, Math.min(50.0f, intent.getFloatExtra("zoomLevel", zoomLevel)));
            zoomTransitionMs = Math.max(60, Math.min(600, intent.getIntExtra("zoomTransitionMs", zoomTransitionMs)));
            zoomSensitivityScale = Math.max(0.1f, Math.min(1.5f, intent.getFloatExtra("zoomSensitivityScale", zoomSensitivityScale)));
            String zMode = intent.getStringExtra("zoomMode");
            if ("toggle".equals(zMode) || "hold".equals(zMode)) zoomMode = zMode;
            String style = intent.getStringExtra("crosshairStyle");
            if (style != null) crosshairStyle = style;
            String color = intent.getStringExtra("crosshairColor");
            if (color != null) crosshairColor = color;
            crosshairSize = intent.getIntExtra("crosshairSize", crosshairSize);
            crosshairGap = intent.getIntExtra("crosshairGap", crosshairGap);
            crosshairThickness = intent.getIntExtra("crosshairThickness", crosshairThickness);
            crosshairOpacity = intent.getIntExtra("crosshairOpacity", crosshairOpacity);
            centerDot = intent.getBooleanExtra("centerDot", centerDot);
        }

        removeViews();
        if (showCrosshair) {
            addCrosshairOverlay();
        }
        addFloatingControlOverlay();
        if (showZoomButton) {
            addFloatingZoomControl();
        }
        startFrameMonitor();
        handler.removeCallbacks(timerRunnable);
        handler.post(timerRunnable);
        return START_STICKY;
    }

    private void startForegroundSafely() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "PRISM Overlay",
                NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(channel);
        }
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        Notification notif = builder
            .setContentTitle("PRISM Overlay Active")
            .setContentText("Crosshair & quick HUD running over apps. Tap PRISM button to close.")
            .setSmallIcon(getApplicationInfo().icon)
            .setOngoing(true)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notif);
        }
    }

    private void addCrosshairOverlay() {
        int canvasSize = dp(64);
        crosshairView = new View(this) {
            private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

            @Override
            protected void onDraw(Canvas canvas) {
                super.onDraw(canvas);
                int parsedColor = Color.CYAN;
                try {
                    parsedColor = Color.parseColor(crosshairColor);
                } catch (IllegalArgumentException ignored) {
                    parsedColor = Color.parseColor("#00d4ff");
                }
                int alpha = Math.max(50, Math.min(255, Math.round(crosshairOpacity * 2.55f)));
                float cx = getWidth() / 2f;
                float cy = getHeight() / 2f;
                float len = Math.max(4f, dp(crosshairSize) / 2f);
                float gap = dp(crosshairGap);
                float thick = Math.max(2f, dp(crosshairThickness));

                paint.setColor(parsedColor);
                paint.setAlpha(alpha);
                paint.setStrokeWidth(thick);
                paint.setStyle(Paint.Style.STROKE);

                if ("classic".equals(crosshairStyle)) {
                    canvas.drawLine(cx, cy - gap, cx, cy - gap - len, paint);
                    canvas.drawLine(cx, cy + gap, cx, cy + gap + len, paint);
                    canvas.drawLine(cx - gap, cy, cx - gap - len, cy, paint);
                    canvas.drawLine(cx + gap, cy, cx + gap + len, cy, paint);
                } else if ("dot".equals(crosshairStyle)) {
                    paint.setStyle(Paint.Style.FILL);
                    canvas.drawCircle(cx, cy, Math.max(3f, thick * 1.4f), paint);
                } else if ("ring".equals(crosshairStyle)) {
                    canvas.drawCircle(cx, cy, Math.max(8f, gap + len * 0.65f), paint);
                } else if ("brackets".equals(crosshairStyle)) {
                    float r = Math.max(10f, gap + len);
                    float arm = len * 0.55f;
                    canvas.drawLine(cx - r, cy - r, cx - r + arm, cy - r, paint);
                    canvas.drawLine(cx - r, cy - r, cx - r, cy + r, paint);
                    canvas.drawLine(cx - r, cy + r, cx - r + arm, cy + r, paint);
                    canvas.drawLine(cx + r, cy - r, cx + r - arm, cy - r, paint);
                    canvas.drawLine(cx + r, cy - r, cx + r, cy + r, paint);
                    canvas.drawLine(cx + r, cy + r, cx + r - arm, cy + r, paint);
                } else {
                    float r = Math.max(8f, gap + len * 0.72f);
                    canvas.drawLine(cx, cy - r, cx + r, cy, paint);
                    canvas.drawLine(cx + r, cy, cx, cy + r, paint);
                    canvas.drawLine(cx, cy + r, cx - r, cy, paint);
                    canvas.drawLine(cx - r, cy, cx, cy - r, paint);
                }

                if (centerDot && !"dot".equals(crosshairStyle)) {
                    paint.setStyle(Paint.Style.FILL);
                    canvas.drawCircle(cx, cy, Math.max(2f, thick * 0.65f), paint);
                }
            }
        };

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
            canvasSize,
            canvasSize,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        // Android 12+ blocks touches beneath untrusted overlays above 0.8 opacity.
        params.alpha = 0.8f;
        params.gravity = Gravity.CENTER;
        windowManager.addView(crosshairView, params);
    }

    private void addFloatingControlOverlay() {
        rootWidget = new LinearLayout(this);
        rootWidget.setOrientation(LinearLayout.VERTICAL);

        final WindowManager.LayoutParams params = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.START;
        params.x = prefs.getInt("pillX", dp(16));
        params.y = prefs.getInt("pillY", dp(90));
        pillParams = params;

        LinearLayout pill = new LinearLayout(this);
        pill.setOrientation(LinearLayout.HORIZONTAL);
        pill.setGravity(Gravity.CENTER_VERTICAL);
        pill.setPadding(dp(12), dp(8), dp(12), dp(8));
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(Color.parseColor("#CC0D111A"));
        pillBg.setCornerRadius(dp(20));
        pillBg.setStroke(dp(1), Color.parseColor("#6600D4FF"));
        pill.setBackground(pillBg);

        TextView badge = new TextView(this);
        badge.setText("PRISM");
        badge.setTextColor(Color.parseColor("#00D4FF"));
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        badge.setPadding(0, 0, dp(8), 0);
        pill.addView(badge);

        fpsText = new TextView(this);
        fpsText.setText(showFps ? "Overlay refresh: -- Hz" : "HUD");
        fpsText.setTextColor(Color.WHITE);
        fpsText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        pill.addView(fpsText);

        pill.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = params.x;
                        startY = params.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - touchX;
                        float dy = event.getRawY() - touchY;
                        if (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6)) {
                            moved = true;
                            params.x = startX + Math.round(dx);
                            params.y = startY + Math.round(dy);
                            if (rootWidget != null) {
                                windowManager.updateViewLayout(rootWidget, params);
                            }
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) {
                            expanded = !expanded;
                            if (expandedPanel != null) {
                                expandedPanel.setVisibility(expanded ? View.VISIBLE : View.GONE);
                            }
                        } else {
                            prefs.edit().putInt("pillX", params.x).putInt("pillY", params.y).apply();
                        }
                        return true;
                }
                return false;
            }
        });

        expandedPanel = new LinearLayout(this);
        expandedPanel.setOrientation(LinearLayout.VERTICAL);
        expandedPanel.setPadding(dp(12), dp(10), dp(12), dp(10));
        expandedPanel.setVisibility(View.GONE);
        GradientDrawable panelBg = new GradientDrawable();
        panelBg.setColor(Color.parseColor("#E60D111A"));
        panelBg.setCornerRadius(dp(14));
        panelBg.setStroke(dp(1), Color.parseColor("#33FFFFFF"));
        expandedPanel.setBackground(panelBg);

        LinearLayout.LayoutParams panelMargin = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        panelMargin.topMargin = dp(6);
        expandedPanel.setLayoutParams(panelMargin);

        cpsText = new TextView(this);
        cpsText.setText("Widget taps/s: 0");
        cpsText.setTextColor(Color.parseColor("#EAF0F7"));
        cpsText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        expandedPanel.addView(cpsText);

        timerText = new TextView(this);
        timerText.setText("00:00");
        timerText.setTextColor(Color.parseColor("#94A3B8"));
        timerText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        timerText.setPadding(0, dp(2), 0, dp(8));
        expandedPanel.addView(timerText);

        Button tapBtn = makePanelButton("Test Widget Tap", "#1A00D4FF", "#00D4FF");
        tapBtn.setOnClickListener(v -> {
            tapTimes.add(System.currentTimeMillis());
            pruneTaps();
            cpsText.setText("Widget taps/s: " + tapTimes.size());
        });
        expandedPanel.addView(tapBtn);

        Button crossBtn = makePanelButton("Toggle Crosshair", "#1FFFFFFF", "#FFFFFF");
        crossBtn.setOnClickListener(v -> {
            showCrosshair = !showCrosshair;
            prefs.edit().putBoolean("showCrosshair", showCrosshair).apply();
            if (crosshairView == null && showCrosshair) {
                addCrosshairOverlay();
            } else if (crosshairView != null) {
                crosshairView.setVisibility(showCrosshair ? View.VISIBLE : View.GONE);
            }
        });
        expandedPanel.addView(crossBtn);

        Button fpsToggleBtn = makePanelButton("Toggle Overlay refresh", "#1FFFFFFF", "#FFFFFF");
        fpsToggleBtn.setOnClickListener(v -> {
            showFps = !showFps;
            prefs.edit().putBoolean("showFps", showFps).apply();
            if (fpsText != null) {
                fpsText.setText(showFps ? "Overlay refresh: -- Hz" : "HUD");
            }
            if (showFps && frameCallback == null) {
                startFrameMonitor();
            }
        });
        expandedPanel.addView(fpsToggleBtn);

        Button zoomToggleBtn = makePanelButton("Toggle Zoom Button", "#1FFFFFFF", "#FFFFFF");
        zoomToggleBtn.setOnClickListener(v -> {
            showZoomButton = !showZoomButton;
            prefs.edit().putBoolean("showZoomButton", showZoomButton).apply();
            if (zoomWidget != null) {
                zoomWidget.setVisibility(showZoomButton ? View.VISIBLE : View.GONE);
            } else if (showZoomButton) {
                addFloatingZoomControl();
            }
        });
        expandedPanel.addView(zoomToggleBtn);

        Button resetPosBtn = makePanelButton("Reset Positions", "#1FFFFFFF", "#94A3B8");
        resetPosBtn.setOnClickListener(v -> {
            int defPillX = dp(16);
            int defPillY = dp(90);
            int defZoomX = dp(20);
            int defZoomY = dp(110);
            prefs.edit()
                .putInt("pillX", defPillX)
                .putInt("pillY", defPillY)
                .putInt("zoomX", defZoomX)
                .putInt("zoomY", defZoomY)
                .apply();
            if (pillParams != null && rootWidget != null) {
                pillParams.x = defPillX;
                pillParams.y = defPillY;
                windowManager.updateViewLayout(rootWidget, pillParams);
            }
            if (zoomParams != null && zoomWidget != null) {
                zoomParams.x = defZoomX;
                zoomParams.y = defZoomY;
                windowManager.updateViewLayout(zoomWidget, zoomParams);
            }
        });
        expandedPanel.addView(resetPosBtn);

        Button closeBtn = makePanelButton("Close Overlay", "#33FF4D6D", "#FF8FA3");
        closeBtn.setOnClickListener(v -> stopSelf());
        expandedPanel.addView(closeBtn);

        rootWidget.addView(pill);
        rootWidget.addView(expandedPanel);
        windowManager.addView(rootWidget, params);
    }

    private Button makePanelButton(String label, String bgHex, String textHex) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextColor(Color.parseColor(textHex));
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        btn.setPadding(dp(12), dp(4), dp(12), dp(4));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(bgHex));
        bg.setCornerRadius(dp(8));
        btn.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(34)
        );
        lp.topMargin = dp(4);
        btn.setLayoutParams(lp);
        return btn;
    }

    private void pruneTaps() {
        long cutoff = System.currentTimeMillis() - 1000L;
        while (!tapTimes.isEmpty() && tapTimes.get(0) < cutoff) {
            tapTimes.remove(0);
        }
    }

    private void startFrameMonitor() {
        if (!showFps) return;
        lastFpsTimestamp = System.nanoTime();
        frameCount = 0;
        frameCallback = new Choreographer.FrameCallback() {
            @Override
            public void doFrame(long frameTimeNanos) {
                if (!isRunning) return;
                frameCount++;
                long elapsed = frameTimeNanos - lastFpsTimestamp;
                if (elapsed >= 1_000_000_000L) {
                    int refreshHz = Math.round(frameCount * 1_000_000_000f / elapsed);
                    if (fpsText != null && showFps) {
                        fpsText.setText("Overlay refresh: " + refreshHz + " Hz");
                    }
                    frameCount = 0;
                    lastFpsTimestamp = frameTimeNanos;
                }
                Choreographer.getInstance().postFrameCallback(this);
            }
        };
        Choreographer.getInstance().postFrameCallback(frameCallback);
    }

    private double computeProjectiveFov(double baseFov, double level) {
        double halfRad = Math.toRadians(baseFov / 2.0);
        double zoomed = Math.atan(Math.tan(halfRad) / Math.max(2.0, Math.min(50.0, level)));
        return Math.round(Math.toDegrees(zoomed * 2.0) * 100.0) / 100.0;
    }

    private void updateZoomOverlayLabels(boolean requested, String cameraStatus, String runtimeCompat) {
        boolean realOk = "OK".equals(cameraStatus);
        zoomHookAvailable = realOk;
        if (!realOk) {
            zoomActive = false;
        }
        String modeTag = "toggle".equals(zoomMode) ? "TOGGLE" : "HOLD";
        if (zoomBtnLabel != null) {
            zoomBtnLabel.setText(realOk
                ? String.format("%.1fx %s", zoomLevel, requested ? "ON" : "ZOOM")
                : String.format("%.1fx ZOOM (Disabled)", zoomLevel));
            zoomBtnLabel.setTextColor(Color.parseColor(realOk ? "#FFFFFF" : "#94A3B8"));
        }
        if (zoomModeText != null) {
            zoomModeText.setText(realOk ? modeTag + (requested ? " · ON" : " · IDLE") : modeTag + " · BLOCKED");
            zoomModeText.setTextColor(Color.parseColor(realOk ? "#00D4FF" : "#64748B"));
        }
        if (zoomCompatText != null) {
            String shortCompat = "VERIFIED".equals(runtimeCompat)
                ? "COMPAT: VERIFIED"
                : ("NO_VERIFIED_BACKEND".equals(runtimeCompat) ? "COMPAT: UNVERIFIED" : "COMPAT: " + runtimeCompat);
            zoomCompatText.setText(shortCompat);
        }
        if (zoomStatusText != null) {
            zoomStatusText.setText(realOk ? "CAM: OK" : cameraStatus);
            zoomStatusText.setTextColor(Color.parseColor(realOk ? "#34D399" : "#FCD34D"));
        }
        if (zoomDisabledReasonText != null) {
            zoomDisabledReasonText.setVisibility(realOk ? View.GONE : View.VISIBLE);
            zoomDisabledReasonText.setText("Disabled: no verified camera backend");
        }
        if (zoomWidget != null) {
            zoomWidget.setAlpha(realOk ? 1.0f : 0.72f);
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(Color.parseColor(realOk ? "#CC0D111A" : "#B310131C"));
            bg.setCornerRadius(dp(16));
            bg.setStroke(dp(1), Color.parseColor(realOk ? "#9900D4FF" : "#66FCD34D"));
            zoomWidget.setBackground(bg);
        }
    }

    private void syncInitialNativeZoomState() {
        PrismNativeLoader.sendCommand("ZOOM_SET_LEVEL", (double) zoomLevel, null);
        PrismNativeLoader.sendCommand("ZOOM_SET_MODE", null, zoomMode);
        String statusRaw = PrismNativeLoader.sendCommand("ZOOM_GET_STATUS", null, null);
        try {
            JSONObject obj = new JSONObject(statusRaw);
            String camStatus = obj.optString("cameraStatus", "NO_FOV_HOOK");
            String compat = obj.optString("runtimeCompatibility", "NO_VERIFIED_BACKEND");
            updateZoomOverlayLabels(false, camStatus, compat);
        } catch (Exception ignored) {
            updateZoomOverlayLabels(false, "NO_FOV_HOOK", "NO_VERIFIED_BACKEND");
        }
    }

    private void dispatchZoomIpc(final boolean active) {
        if (!zoomHookAvailable) {
            zoomActive = false;
            handler.post(() -> updateZoomOverlayLabels(false, "NO_FOV_HOOK", "NO_VERIFIED_BACKEND"));
            return;
        }
        zoomActive = active;
        final String command = active ? "ZOOM_ENABLE" : "ZOOM_DISABLE";
        final double targetFov = active ? computeProjectiveFov(75.0, zoomLevel) : 75.0;
        final double sensMult = active ? (targetFov / 75.0) * zoomSensitivityScale : 1.0;

        new Thread(() -> {
            // 1. Validate & execute command in-process through native libprism_loader.so (JNI)
            String nativeRaw = PrismNativeLoader.sendCommand(
                command,
                active ? (double) zoomLevel : null,
                null
            );
            String cameraStatus = "NO_FOV_HOOK";
            String runtimeCompat = PrismNativeLoader.isLibraryLoaded()
                ? "NO_VERIFIED_BACKEND"
                : "NO_NATIVE_LIB";
            try {
                JSONObject nativeObj = new JSONObject(nativeRaw);
                cameraStatus = nativeObj.optString("cameraStatus", "NO_FOV_HOOK");
                runtimeCompat = nativeObj.optString("runtimeCompatibility", runtimeCompat);
            } catch (Exception ignored) {
                cameraStatus = "NO_FOV_HOOK";
            }

            // 2. Also attempt external abstract-namespace socket prism_zoom_ipc if a verified runtime listens
            LocalSocket socket = null;
            try {
                JSONObject payload = new JSONObject();
                payload.put("protocol", "prism-zoom-ipc-v1");
                payload.put("command", command);
                payload.put("active", active);
                payload.put("zoomLevel", zoomLevel);
                payload.put("mode", zoomMode);
                payload.put("baseFov", 75.0);
                payload.put("targetFov", targetFov);
                payload.put("transitionMs", zoomTransitionMs);
                payload.put("sensitivityMultiplier", sensMult);
                payload.put("timestampMs", System.currentTimeMillis());

                socket = new LocalSocket();
                socket.connect(new LocalSocketAddress("prism_zoom_ipc", LocalSocketAddress.Namespace.ABSTRACT));
                OutputStream out = socket.getOutputStream();
                out.write((payload.toString() + "\n").getBytes(StandardCharsets.UTF_8));
                out.flush();
            } catch (Exception ignored) {
                // Fail closed honestly: never fake camera FOV zoom with screen magnification
            } finally {
                if (socket != null) {
                    try { socket.close(); } catch (Exception ignored) {}
                }
            }

            final String finalCamStatus = cameraStatus;
            final String finalCompat = runtimeCompat;
            handler.post(() -> updateZoomOverlayLabels(active, finalCamStatus, finalCompat));
        }).start();
    }

    private void addFloatingZoomControl() {
        zoomWidget = new LinearLayout(this);
        zoomWidget.setOrientation(LinearLayout.VERTICAL);
        zoomWidget.setGravity(Gravity.CENTER_HORIZONTAL);
        zoomWidget.setPadding(dp(12), dp(8), dp(12), dp(8));

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#CC0D111A"));
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), Color.parseColor("#9900D4FF"));
        zoomWidget.setBackground(bg);

        zoomBtnLabel = new TextView(this);
        zoomBtnLabel.setText(String.format("%.1fx ZOOM", zoomLevel));
        zoomBtnLabel.setTextColor(Color.WHITE);
        zoomBtnLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        zoomWidget.addView(zoomBtnLabel);

        zoomModeText = new TextView(this);
        zoomModeText.setText(("toggle".equals(zoomMode) ? "TOGGLE" : "HOLD") + " · IDLE");
        zoomModeText.setTextColor(Color.parseColor("#00D4FF"));
        zoomModeText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9);
        zoomWidget.addView(zoomModeText);

        zoomCompatText = new TextView(this);
        zoomCompatText.setText("COMPAT: CHECKING");
        zoomCompatText.setTextColor(Color.parseColor("#94A3B8"));
        zoomCompatText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8);
        zoomWidget.addView(zoomCompatText);

        zoomStatusText = new TextView(this);
        zoomStatusText.setText("NO_FOV_HOOK");
        zoomStatusText.setTextColor(Color.parseColor("#FCD34D"));
        zoomStatusText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9);
        zoomWidget.addView(zoomStatusText);

        zoomDisabledReasonText = new TextView(this);
        zoomDisabledReasonText.setText("Disabled: no verified camera backend");
        zoomDisabledReasonText.setTextColor(Color.parseColor("#FDE68A"));
        zoomDisabledReasonText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8);
        zoomWidget.addView(zoomDisabledReasonText);

        syncInitialNativeZoomState();

        final WindowManager.LayoutParams params = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.BOTTOM | Gravity.END;
        params.x = prefs.getInt("zoomX", dp(20));
        params.y = prefs.getInt("zoomY", dp(110));
        zoomParams = params;

        zoomWidget.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = params.x;
                        startY = params.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        moved = false;
                        if (zoomHookAvailable && "hold".equals(zoomMode)) {
                            dispatchZoomIpc(true);
                        }
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = touchX - event.getRawX();
                        float dy = touchY - event.getRawY();
                        if (Math.abs(dx) > dp(10) || Math.abs(dy) > dp(10)) {
                            moved = true;
                            params.x = startX + Math.round(dx);
                            params.y = startY + Math.round(dy);
                            if (zoomWidget != null) {
                                windowManager.updateViewLayout(zoomWidget, params);
                            }
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        if (moved) {
                            prefs.edit().putInt("zoomX", params.x).putInt("zoomY", params.y).apply();
                        }
                        if (!zoomHookAvailable) {
                            // Stay disabled and keep NO_FOV_HOOK reason visible; allow drag only.
                            return true;
                        }
                        if ("hold".equals(zoomMode)) {
                            dispatchZoomIpc(false);
                        } else if (!moved && event.getAction() == MotionEvent.ACTION_UP) {
                            dispatchZoomIpc(!zoomActive);
                        }
                        return true;
                }
                return false;
            }
        });

        windowManager.addView(zoomWidget, params);
    }

    private void removeViews() {
        if (windowManager == null) return;
        if (crosshairView != null) {
            try { windowManager.removeView(crosshairView); } catch (Exception ignored) {}
            crosshairView = null;
        }
        if (rootWidget != null) {
            try { windowManager.removeView(rootWidget); } catch (Exception ignored) {}
            rootWidget = null;
        }
        if (zoomWidget != null) {
            try { windowManager.removeView(zoomWidget); } catch (Exception ignored) {}
            zoomWidget = null;
        }
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        handler.removeCallbacks(timerRunnable);
        if (frameCallback != null) {
            try { Choreographer.getInstance().removeFrameCallback(frameCallback); } catch (Exception ignored) {}
        }
        removeViews();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
