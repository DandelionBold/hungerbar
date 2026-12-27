// A small JSON reader and writer: the program needs nothing of .NET's bigger ones, which take long to load.
// Objects are Dictionary<string, object>, arrays List<object>, numbers double, and true, false, null as they are.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace HungerbarOverlay
{
    internal static class Json
    {
        public static object Parse(string s)
        {
            int i = 0;
            object v = Value(s, ref i, 0);
            Space(s, ref i);
            if (i != s.Length) throw new FormatException("text after the end at " + i);
            return v;
        }

        private static void Space(string s, ref int i)
        {
            while (i < s.Length && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) i++;
        }

        private static object Value(string s, ref int i, int depth)
        {
            if (depth > 32) throw new FormatException("too deep");
            Space(s, ref i);
            if (i >= s.Length) throw new FormatException("ended early");
            char c = s[i];
            if (c == '{')
            {
                Dictionary<string, object> o = new Dictionary<string, object>();
                i++;
                Space(s, ref i);
                if (i < s.Length && s[i] == '}') { i++; return o; }
                while (true)
                {
                    Space(s, ref i);
                    string k = Text(s, ref i);
                    Space(s, ref i);
                    Take(s, ref i, ':');
                    o[k] = Value(s, ref i, depth + 1);
                    Space(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    Take(s, ref i, '}');
                    return o;
                }
            }
            if (c == '[')
            {
                List<object> a = new List<object>();
                i++;
                Space(s, ref i);
                if (i < s.Length && s[i] == ']') { i++; return a; }
                while (true)
                {
                    a.Add(Value(s, ref i, depth + 1));
                    Space(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    Take(s, ref i, ']');
                    return a;
                }
            }
            if (c == '"') return Text(s, ref i);
            if (Word(s, ref i, "true")) return true;
            if (Word(s, ref i, "false")) return false;
            if (Word(s, ref i, "null")) return null;
            int from = i;
            while (i < s.Length && "+-0123456789.eE".IndexOf(s[i]) >= 0) i++;
            return double.Parse(s.Substring(from, i - from), NumberStyles.Float, CultureInfo.InvariantCulture);
        }

        private static bool Word(string s, ref int i, string w)
        {
            if (string.CompareOrdinal(s, i, w, 0, w.Length) != 0) return false;
            i += w.Length;
            return true;
        }

        private static void Take(string s, ref int i, char c)
        {
            if (i >= s.Length || s[i] != c) throw new FormatException("expected " + c + " at " + i);
            i++;
        }

        private static string Text(string s, ref int i)
        {
            Take(s, ref i, '"');
            int from = i;
            while (i < s.Length && s[i] != '"' && s[i] != '\\') i++;
            if (i < s.Length && s[i] == '"') return s.Substring(from, i++ - from);
            StringBuilder b = new StringBuilder(s, from, i - from, 64);
            while (true)
            {
                if (i >= s.Length) throw new FormatException("a text without its end");
                char c = s[i++];
                if (c == '"') return b.ToString();
                if (c != '\\') { b.Append(c); continue; }
                if (i >= s.Length) throw new FormatException("a text without its end");
                c = s[i++];
                switch (c)
                {
                    case 'n': b.Append('\n'); break;
                    case 't': b.Append('\t'); break;
                    case 'r': b.Append('\r'); break;
                    case 'b': b.Append('\b'); break;
                    case 'f': b.Append('\f'); break;
                    case 'u':
                        b.Append((char)int.Parse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture));
                        i += 4;
                        break;
                    default: b.Append(c); break;
                }
            }
        }

        // ---------- reading what was parsed, never throwing on a missing or odd value ----------
        public static object Get(object o, string k)
        {
            Dictionary<string, object> d = o as Dictionary<string, object>;
            object v;
            return d != null && d.TryGetValue(k, out v) ? v : null;
        }
        public static string Str(object o, string k) { return Get(o, k) as string; }
        public static bool Flag(object o, string k) { object v = Get(o, k); return v is bool && (bool)v; }
        public static double Num(object o, string k, double or) { object v = Get(o, k); return v is double ? (double)v : or; }
        public static int Int(object o, string k, int or) { object v = Get(o, k); return v is double ? (int)(double)v : or; }
        public static List<object> List(object o, string k) { return Get(o, k) as List<object> ?? new List<object>(); }

        // ---------- writing: key, value, key, value (a string, a number or a bool) ----------
        public static string Line(params object[] kv)
        {
            StringBuilder b = new StringBuilder("{");
            for (int i = 0; i + 1 < kv.Length; i += 2)
            {
                if (i > 0) b.Append(',');
                Quote(b, (string)kv[i]);
                b.Append(':');
                object v = kv[i + 1];
                if (v == null) b.Append("null");
                else if (v is string) Quote(b, (string)v);
                else if (v is bool) b.Append((bool)v ? "true" : "false");
                else b.Append(Convert.ToString(v, CultureInfo.InvariantCulture));
            }
            return b.Append('}').ToString();
        }

        private static void Quote(StringBuilder b, string s)
        {
            b.Append('"');
            foreach (char c in s)
            {
                if (c == '"' || c == '\\') b.Append('\\').Append(c);
                else if (c < ' ') b.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                else b.Append(c);
            }
            b.Append('"');
        }
    }
}
