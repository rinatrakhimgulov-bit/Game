Shader "Iskazhenie/MedicBloodVisible" {
    Properties { _MainTex ("Blood and torn cloth", 2D) = "white" {} _Color ("Color", Color) = (1,1,1,1) }
    SubShader {
        Tags { "Queue"="Transparent+71" "RenderType"="Transparent" }
        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off
        ZTest LEqual
        Offset -2, -2
        Cull Off
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex;
            float4 _Color;
            struct Input { float4 vertex : POSITION; float2 uv : TEXCOORD0; };
            struct Output { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; };
            Output vert(Input v) { Output o; o.pos=UnityObjectToClipPos(v.vertex); o.uv=v.uv; return o; }
            fixed4 frag(Output i) : SV_Target {
                fixed4 c=tex2D(_MainTex,i.uv)*_Color;
                c.a=saturate(c.a*1.14h);
                return c;
            }
            ENDCG
        }
    }
    Fallback Off
}
