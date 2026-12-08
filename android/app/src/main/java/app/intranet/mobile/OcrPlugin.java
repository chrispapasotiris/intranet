package app.intranet.mobile;

import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.File;

@CapacitorPlugin(name = "Ocr")
public class OcrPlugin extends Plugin {
  @PluginMethod
  public void ocrFile(PluginCall call) {
    try {
      File base = getContext().getExternalFilesDir(null);
      File dir = new File(base, "media").getCanonicalFile();
      File old = new File(base, "videos").getCanonicalFile();
      File f = new File(call.getString("path")).getCanonicalFile();
      if (!f.getPath().startsWith(dir.getPath() + File.separator) &&
          !f.getPath().startsWith(old.getPath() + File.separator)) { call.reject("Εκτός βιβλιοθήκης."); return; }
      TextRecognizer rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
      InputImage img = InputImage.fromFilePath(getContext(), Uri.fromFile(f));
      rec.process(img)
        .addOnSuccessListener(res -> {
          JSObject o = new JSObject();
          o.put("text", res.getText());
          call.resolve(o);
        })
        .addOnFailureListener(e -> call.reject(e.getMessage() == null ? "OCR απέτυχε" : e.getMessage()));
    } catch (Exception e) { call.reject(e.getMessage()); }
  }
}
